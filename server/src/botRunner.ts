/**
 * BotRunner: drives bot turns with realistic timing delays.
 * After every game state change, call scheduleBotTurn() — it detects
 * whether the current turn belongs to a bot seat and fires the appropriate
 * action after a short delay.
 */

import type { GameState, Seat } from '../../src/engine/types.js';
import { partnerOf } from '../../src/engine/types.js';
import {
  actionBid, actionNameTrump, actionPartnerSend,
  actionWinnerReturn, actionStartTricks, actionPlayCard, actionPass,
  actionNextHand,
} from '../../src/engine/game.js';
import {
  botBidDecision, botSelectPartnerPass,
  botSelectWinnerReturn, botPlayCard, pickBestTrump,
} from '../../src/engine/bot.js';
import { MIN_BID } from '../../src/engine/bid.js';
import { getMeldCards } from '../../src/engine/meld.js';
import type { Room } from './types.js';
import { getRoom, initMeldPhase, declareMeld } from './rooms.js';
import { persistRoom } from './db.js';

// Timing (ms) — PRD requirements: bid ≤1500ms, pass ≤2000ms, play ≤1500ms
const DELAY_BID = 1000;
const DELAY_TRUMP = 600;
const DELAY_PASS = 1500;
const DELAY_PLAY = 1000;
const DELAY_MELD = 1200;   // space out bot meld declarations so players can see them
const DELAY_NEXT_HAND = 12000; // allow players to read the end-of-hand summary

// One pending timer per room
const pendingTimers = new Map<string, ReturnType<typeof setTimeout>>();

export type BroadcastFn = (room: Room) => void;

// Clear any pending bot timer for a room (call on human actions to avoid races).
export function cancelBotTimer(roomCode: string): void {
  const t = pendingTimers.get(roomCode);
  if (t) {
    clearTimeout(t);
    pendingTimers.delete(roomCode);
  }
}

// Entry point: call after any state change to let bots act if it's their turn.
export function scheduleBotTurn(roomCode: string, broadcast: BroadcastFn): void {
  cancelBotTimer(roomCode);
  const room = getRoom(roomCode);
  if (!room || !room.gameState) return;

  const delay = getBotDelay(room.gameState, room);
  if (delay === null) return; // not a bot's turn

  const timer = setTimeout(() => {
    pendingTimers.delete(roomCode);
    executeBotTurn(roomCode, broadcast);
  }, delay);

  pendingTimers.set(roomCode, timer);
}

// ─── Determine if the current turn is a bot's, and which delay to use ─────────

function getBotDelay(gs: GameState, room: Room): number | null {
  const hand = gs.currentHand;

  switch (gs.phase) {
    case 'bidding': {
      if (!hand) return null;
      const seat = hand.bidState.currentTurn;
      return isBotSeat(room, seat) ? DELAY_BID : null;
    }
    case 'naming_trump': {
      if (!hand) return null;
      const seat = hand.bidState.highBidderSeat!;
      return isBotSeat(room, seat) ? DELAY_TRUMP : null;
    }
    case 'partner_passing': {
      if (!hand) return null;
      const partnerSeat = partnerOf(hand.bidState.highBidderSeat!);
      return isBotSeat(room, partnerSeat) ? DELAY_PASS : null;
    }
    case 'winner_returning': {
      if (!hand) return null;
      const seat = hand.bidState.highBidderSeat!;
      return isBotSeat(room, seat) ? DELAY_PASS : null;
    }
    case 'meld': {
      // Fire per undeclared bot seat — human must click "Lay Down" separately
      const nextBot = findNextBotMeldSeat(room);
      return nextBot !== null ? DELAY_MELD : null;
    }
    case 'trick_play': {
      if (!hand?.trickState) return null;
      const seat = hand.trickState.currentTurn;
      return isBotSeat(room, seat) ? DELAY_PLAY : null;
    }
    case 'hand_complete':
      // Auto-advance after summary timeout
      return DELAY_NEXT_HAND;
    default:
      return null;
  }
}

function isBotSeat(room: Room, seat: Seat): boolean {
  const occupant = room.seats[seat];
  return occupant?.type === 'bot';
}

function findNextBotMeldSeat(room: Room): Seat | null {
  const declared = room.meldDeclaredBy ?? [false, false, false, false];
  for (let i = 0; i < 4; i++) {
    const seat = i as Seat;
    if (room.seats[seat]?.type === 'bot' && !declared[seat]) return seat;
  }
  return null;
}

// ─── Execute the bot's action ─────────────────────────────────────────────────

function executeBotTurn(roomCode: string, broadcast: BroadcastFn): void {
  const room = getRoom(roomCode);
  if (!room || !room.gameState) return;

  try {
    const prevPhase = room.gameState.phase;

    // If we're about to enter meld phase, initialize declaration tracking BEFORE
    // applyBotAction runs — otherwise stale meldDeclaredBy from the previous hand
    // causes allDone to fire immediately and skips the meld display.
    const nextGs = previewNextPhase(room.gameState, room);
    if (nextGs === 'meld' && prevPhase !== 'meld') {
      initMeldPhase(roomCode);
      console.log(`[meld] ${roomCode} — phase initialized, seats:`, room.seats.map(s => s?.type ?? 'empty'));
    }

    room.gameState = applyBotAction(room.gameState, room);

    if (room.gameState.phase === 'meld') {
      console.log(`[meld] ${roomCode} — after bot action, declaredBy:`, room.meldDeclaredBy);
    }

    persistRoom(room);
    broadcast(room);
    scheduleBotTurn(roomCode, broadcast);
  } catch (err) {
    console.error(`[bot] Error in room ${roomCode}:`, err);
  }
}

// Peek at what phase applyBotAction will produce, without mutating state.
function previewNextPhase(gs: GameState, room: Room): GameState['phase'] | null {
  switch (gs.phase) {
    case 'winner_returning': return 'meld';
    default: return null;
  }
}

function applyBotAction(gs: GameState, room: Room): GameState {
  const hand = gs.currentHand!;

  switch (gs.phase) {
    case 'bidding': {
      const seat = hand.bidState.currentTurn;
      // Forced bid: all others passed with no bids placed — dealer must bid MIN_BID
      const activePlayers = ([0, 1, 2, 3] as Seat[]).filter(s => !hand.bidState.passed[s]);
      const isForced = activePlayers.length === 1 && hand.bidState.highBidderSeat === null;
      if (isForced) return actionBid(gs, seat, MIN_BID);
      const decision = botBidDecision(hand.hands[seat], hand.bidState);
      return decision.action === 'bid'
        ? actionBid(gs, seat, decision.amount!)
        : actionPass(gs, seat);
    }

    case 'naming_trump': {
      const seat = hand.bidState.highBidderSeat!;
      const trump = pickBestTrump(hand.hands[seat]);
      return actionNameTrump(gs, seat, trump);
    }

    case 'partner_passing': {
      const winnerSeat = hand.bidState.highBidderSeat!;
      const partnerSeat = partnerOf(winnerSeat);
      const trump = hand.trumpSuit!;
      const cardIds = botSelectPartnerPass(hand.hands[partnerSeat], trump);
      return actionPartnerSend(gs, partnerSeat, cardIds);
    }

    case 'winner_returning': {
      const seat = hand.bidState.highBidderSeat!;
      const trump = hand.trumpSuit!;
      const cardIds = botSelectWinnerReturn(hand.hands[seat], trump);
      return actionWinnerReturn(gs, seat, cardIds);
    }

    case 'meld': {
      const trump = gs.currentHand!.trumpSuit!;
      const nextBot = findNextBotMeldSeat(room);
      if (nextBot !== null) {
        const cards = getMeldCards(gs.currentHand!.hands[nextBot], trump);
        const allDone = declareMeld(room.code, nextBot, cards);
        // Only auto-advance if there are no human players — human games advance
        // when the human clicks "Lay Down Meld" via the meld:declare handler.
        const hasHuman = room.seats.some(s => s?.type === 'human');
        if (allDone && !hasHuman) return actionStartTricks(gs);
      }
      return gs;
    }

    case 'trick_play': {
      const ts = hand.trickState!;
      const seat = ts.currentTurn;
      const cardId = botPlayCard({
        seat,
        hand: hand.hands[seat],
        trickState: ts,
        trump: hand.trumpSuit!,
        completedTricks: ts.completed,
      });
      return actionPlayCard(gs, seat, cardId);
    }

    case 'hand_complete':
      return actionNextHand(gs);

    default:
      return gs;
  }
}
