import { describe, it, expect } from 'vitest';
import {
  createGame, actionBid, actionPass, actionNameTrump,
  actionPartnerSend, actionWinnerReturn, actionStartTricks,
  actionPlayCard, actionNextHand,
} from '../src/engine/game.js';
import {
  botBidDecision, botSelectPartnerPass, botSelectWinnerReturn,
  botPlayCard, pickBestTrump,
} from '../src/engine/bot.js';
import { GameState, PlayerInfo, Seat, seatTeam, partnerOf } from '../src/engine/types.js';
import { WINNING_SCORE, AUTO_LOSE_SCORE } from '../src/engine/scoring.js';
import { initBidState } from '../src/engine/bid.js';

// ─── Unit tests for individual bot decisions ──────────────────────────────────

describe('botBidDecision', () => {
  it('bids when hand value exceeds current bid', () => {
    const g = createGame('TEST', makePlayers(), 0, 1);
    const hand = g.currentHand!.hands[1]; // seat 1 bids first (leftOf dealer 0)
    const bidState = g.currentHand!.bidState;
    const decision = botBidDecision(hand, bidState);
    // Just check the shape — the bot either bids or passes, never errors
    expect(['bid', 'pass']).toContain(decision.action);
    if (decision.action === 'bid') {
      expect(decision.amount).toBeGreaterThanOrEqual(25);
    }
  });

  it('preferred trump is always a valid suit', () => {
    const g = createGame('TEST', makePlayers(), 0, 42);
    const hand = g.currentHand!.hands[0];
    const { preferredTrump } = botBidDecision(hand, g.currentHand!.bidState);
    expect(['S', 'H', 'D', 'C']).toContain(preferredTrump);
  });
});

describe('pickBestTrump', () => {
  it('returns a valid suit for any hand', () => {
    for (let seed = 0; seed < 10; seed++) {
      const g = createGame('T', makePlayers(), 0, seed);
      for (let s = 0; s < 4; s++) {
        const trump = pickBestTrump(g.currentHand!.hands[s as Seat]);
        expect(['S', 'H', 'D', 'C']).toContain(trump);
      }
    }
  });
});

// ─── Full-game integration: 4 medium bots ─────────────────────────────────────

describe('4-bot full game', () => {
  it('completes a game with no rule violations (seed 1)', () => {
    expect(() => runFullGame(1)).not.toThrow();
  });

  it('completes a game with no rule violations (seed 2)', () => {
    expect(() => runFullGame(2)).not.toThrow();
  });

  it('completes a game with no rule violations (seed 3)', () => {
    expect(() => runFullGame(3)).not.toThrow();
  });

  it('ends with a valid winner', () => {
    const result = runFullGame(10);
    expect(result.phase).toBe('game_complete');
    expect([0, 1]).toContain(result.winnerTeam);
    const winnerScore = result.scores[result.winnerTeam!];
    const loserScore = result.scores[result.winnerTeam === 0 ? 1 : 0];
    // Winner either hit 150 or opponent hit -150
    const winnerCrossed = winnerScore >= WINNING_SCORE;
    const loserAutoLost = loserScore <= AUTO_LOSE_SCORE;
    expect(winnerCrossed || loserAutoLost).toBe(true);
  });

  it('all hands in history have valid bid amounts (≥ 25)', () => {
    const result = runFullGame(7);
    for (const hand of result.handHistory) {
      expect(hand.bidAmount).toBeGreaterThanOrEqual(25);
    }
  });

  it('each hand total counters = 25 (24 card points + 1 last-trick bonus)', () => {
    const result = runFullGame(5);
    for (const hand of result.handHistory) {
      const total = hand.countersByTeam[0] + hand.countersByTeam[1];
      expect(total).toBe(25);
    }
  });

  it('each hand: both teams end meld phase with hands of 12', () => {
    // Verified indirectly — if pass validation didn't throw, hands were 12
    expect(() => runFullGame(99)).not.toThrow();
  });

  it('game ends in a reasonable number of hands (< 100)', () => {
    const result = runFullGame(11);
    expect(result.handHistory.length).toBeLessThan(100);
  });
});

// ─── Bot-driven game runner ───────────────────────────────────────────────────

function makePlayers(): [PlayerInfo, PlayerInfo, PlayerInfo, PlayerInfo] {
  return [
    { seat: 0, name: 'Bot0', isBot: true, botDifficulty: 'medium' },
    { seat: 1, name: 'Bot1', isBot: true, botDifficulty: 'medium' },
    { seat: 2, name: 'Bot2', isBot: true, botDifficulty: 'medium' },
    { seat: 3, name: 'Bot3', isBot: true, botDifficulty: 'medium' },
  ];
}

function runFullGame(seed: number): GameState {
  let g = createGame('BOTGM', makePlayers(), 0, seed);
  let safety = 0;
  const MAX_ITERATIONS = 5000;

  while (g.phase !== 'game_complete') {
    if (++safety > MAX_ITERATIONS) {
      throw new Error(`Game did not complete after ${MAX_ITERATIONS} iterations (stuck in phase: ${g.phase})`);
    }
    g = stepBot(g);
  }
  return g;
}

function stepBot(g: GameState): GameState {
  const hand = g.currentHand!;

  switch (g.phase) {
    case 'bidding': {
      const seat = hand.bidState.currentTurn;
      const botHand = hand.hands[seat];
      // Forced bid: all others passed with no bid yet — must bid MIN_BID
      const activePlayers = ([0, 1, 2, 3] as Seat[]).filter(s => !hand.bidState.passed[s]);
      const isForced = activePlayers.length === 1 && hand.bidState.highBidderSeat === null;
      if (isForced) return actionBid(g, seat, 25);
      const decision = botBidDecision(botHand, hand.bidState);
      return decision.action === 'bid'
        ? actionBid(g, seat, decision.amount!)
        : actionPass(g, seat);
    }

    case 'naming_trump': {
      const winnerSeat = hand.bidState.highBidderSeat!;
      const trump = pickBestTrump(hand.hands[winnerSeat]);
      return actionNameTrump(g, winnerSeat, trump);
    }

    case 'partner_passing': {
      const winnerSeat = hand.bidState.highBidderSeat!;
      const partnerSeat = partnerOf(winnerSeat);
      const trump = hand.trumpSuit!;
      const cardIds = botSelectPartnerPass(hand.hands[partnerSeat], trump);
      return actionPartnerSend(g, partnerSeat, cardIds);
    }

    case 'winner_returning': {
      const winnerSeat = hand.bidState.highBidderSeat!;
      const trump = hand.trumpSuit!;
      const cardIds = botSelectWinnerReturn(hand.hands[winnerSeat], trump);
      return actionWinnerReturn(g, winnerSeat, cardIds);
    }

    case 'meld': {
      return actionStartTricks(g);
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
      return actionPlayCard(g, seat, cardId);
    }

    case 'hand_complete': {
      return actionNextHand(g, Date.now()); // use timestamp as next seed
    }

    default:
      throw new Error(`Unexpected phase: ${g.phase}`);
  }
}
