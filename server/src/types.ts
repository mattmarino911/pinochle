import type {
  Card, GamePhase, GameState, Hand, HandResult, MeldBySeat,
  PassPhase, Seat, Suit, TeamId, TrickRecord,
} from '../../src/engine/types.js';

export type BotDifficulty = 'easy' | 'medium' | 'hard';

// ─── Seat occupancy ───────────────────────────────────────────────────────────

export interface HumanSeat {
  type: 'human';
  sessionId: string;
  name: string;
}

export interface BotSeat {
  type: 'bot';
  difficulty: BotDifficulty;
  name: string;
}

export type SeatOccupant = HumanSeat | BotSeat | null;

// ─── Room ─────────────────────────────────────────────────────────────────────

export interface Room {
  code: string;
  hostSessionId: string;
  seats: [SeatOccupant, SeatOccupant, SeatOccupant, SeatOccupant];
  status: 'lobby' | 'playing' | 'complete';
  botDifficulty: BotDifficulty;
  winningScore: number;         // configurable (default 150)
  gameState: GameState | null;
  createdAt: number;
  // Meld declaration tracking (reset each hand when meld phase starts)
  meldDeclaredBy?: [boolean, boolean, boolean, boolean];
  meldDisplayCards?: [Card[], Card[], Card[], Card[]];
}

// ─── Session ──────────────────────────────────────────────────────────────────

export interface Session {
  id: string;           // secret token, stored client-side
  name: string;
  roomCode: string;
  seat: Seat;
  socketId: string | null;
  connected: boolean;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
}

// ─── Socket event payloads ────────────────────────────────────────────────────
// Client → Server

export interface JoinPayload {
  name: string;
  roomCode: string;
  sessionToken?: string; // present on reconnect
}

export interface FillBotsPayload {
  difficulty: BotDifficulty;
}

export interface StartGamePayload {
  winningScore?: number;
}

export interface BidPayload    { amount: number }
export interface TrumpPayload  { suit: Suit }
export interface PassPayload   { cardIds: number[] }
export interface MeldPayload   { cardIds: number[] }
export interface PlayPayload   { cardId: number }

// Server → Client

export interface JoinedPayload {
  sessionToken: string;
  seat: Seat;
  roomCode: string;
}

export interface ErrorPayload {
  message: string;
}

// ─── Scoped game view (sent to each client) ───────────────────────────────────

export interface SeatInfo {
  seat: Seat;
  name: string;
  type: 'human' | 'bot';
  cardCount: number;      // visible to all
  connected: boolean;     // for humans; bots always "connected"
}

export interface PublicTrickState {
  trickNumber: number;
  leadSeat: Seat;
  currentTurn: Seat;
  plays: { seat: Seat; card: Card }[];
  completedTricks: TrickRecord[];
}

export interface ScopedGameView {
  phase: GamePhase;
  roomCode: string;
  seats: SeatInfo[];
  mySeat: Seat;
  myHand: Card[];               // only this player's actual cards
  scores: [number, number];
  dealerSeat: Seat;
  handNumber: number;
  bidState: {
    currentBid: number;
    highBidderSeat: Seat | null;
    passed: [boolean, boolean, boolean, boolean];
    currentTurn: Seat;
    complete: boolean;
    bidsBySeat: [number | 'pass' | null, number | 'pass' | null, number | 'pass' | null, number | 'pass' | null];
  } | null;
  trumpSuit: Suit | null;
  passPhase: PassPhase | null;  // what pass step we're on
  partnerPassedCardIds: number[]; // IDs of the 4 cards the partner sent (visible to bid winner during winner_returning)
  meldBySeat: MeldBySeat | null;
  meldDeclaredBy: [boolean, boolean, boolean, boolean];
  meldDisplayCards: [Card[], Card[], Card[], Card[]];
  trickState: PublicTrickState | null;
  handHistory: HandResult[];
  winnerTeam: TeamId | null;
  winReason: 'score' | 'all_eight_nines' | null;
  winningScore: number;
}
