import type { Seat } from '../../src/engine/types.js';
import type { Room, ScopedGameView, SeatInfo } from './types.js';

// Build the game view a specific seat is allowed to see.
// The engine never leaks other players' hands — this function enforces that
// at the transport layer too.
export function buildScopedView(room: Room, forSeat: Seat): ScopedGameView {
  const gs = room.gameState!;
  const hand = gs.currentHand;

  // ── Seat info (visible to all) ───────────────────────────────────────────
  const seats: SeatInfo[] = room.seats.map((occupant, i) => {
    const cardCount = hand ? hand.hands[i as Seat].length : 0;
    if (!occupant) {
      return { seat: i as Seat, name: '(empty)', type: 'human', cardCount, connected: false };
    }
    return {
      seat: i as Seat,
      name: occupant.name,
      type: occupant.type,
      cardCount,
      connected: occupant.type === 'bot' ? true : isConnected(room, i as Seat),
    };
  });

  // ── My hand ──────────────────────────────────────────────────────────────
  const myHand = hand ? hand.hands[forSeat] : [];

  // ── Trick state (public — cards played are visible, not unplayed hands) ──
  const trickState = hand?.trickState
    ? {
        trickNumber: hand.trickState.trickNumber,
        leadSeat: hand.trickState.leadSeat,
        currentTurn: hand.trickState.currentTurn,
        plays: hand.trickState.plays,
        completedTricks: hand.trickState.completed,
      }
    : null;

  // ── Pass phase ───────────────────────────────────────────────────────────
  const passPhase = hand?.passState?.phase ?? null;

  // Cards the partner sent to the bid winner — only revealed to the bid winner
  // during winner_returning so they can highlight the new arrivals.
  const partnerPassedCardIds: number[] =
    gs.phase === 'winner_returning' &&
    hand?.passState?.partnerCards != null &&
    hand.bidState.highBidderSeat === forSeat
      ? hand.passState.partnerCards.map(c => c.id)
      : [];

  return {
    phase: gs.phase,
    roomCode: room.code,
    seats,
    mySeat: forSeat,
    myHand,
    scores: gs.scores,
    dealerSeat: gs.dealerSeat,
    handNumber: gs.handNumber,
    bidState: hand ? hand.bidState : null,
    trumpSuit: hand?.trumpSuit ?? null,
    passPhase,
    partnerPassedCardIds,
    meldBySeat: hand?.meldBySeat ?? null,
    meldDeclaredBy: room.meldDeclaredBy ?? [false, false, false, false],
    meldDisplayCards: room.meldDisplayCards ?? [[], [], [], []],
    trickState,
    handHistory: gs.handHistory,
    winnerTeam: gs.winnerTeam,
    winReason: gs.winReason,
    winningScore: room.winningScore,
  };
}

// ── Lobby view (before game starts) ─────────────────────────────────────────
export interface LobbyView {
  roomCode: string;
  seats: { seat: Seat; name: string; type: 'human' | 'bot' | 'empty'; connected: boolean }[];
  isHost: boolean;
  botDifficulty: string;
  winningScore: number;
}

export function buildLobbyView(room: Room, sessionId: string): LobbyView {
  return {
    roomCode: room.code,
    seats: room.seats.map((s, i) => ({
      seat: i as Seat,
      name: s?.name ?? '(empty)',
      type: s ? s.type : 'empty',
      connected: s?.type === 'human' ? isConnected(room, i as Seat) : s !== null,
    })),
    isHost: room.hostSessionId === sessionId,
    botDifficulty: room.botDifficulty,
    winningScore: room.winningScore,
  };
}

function isConnected(room: Room, seat: Seat): boolean {
  const occupant = room.seats[seat];
  if (!occupant || occupant.type !== 'human') return false;
  // Defer to sessions map via the sessionId; caller checks connection status
  // We don't import sessions here to avoid circular deps — the connected field
  // is injected by the handler layer when building views.
  return true; // placeholder; handlers override this
}
