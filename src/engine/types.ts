export type Suit = 'S' | 'H' | 'D' | 'C';
export type Rank = 'A' | '10' | 'K' | 'Q' | 'J' | '9';
export type Seat = 0 | 1 | 2 | 3;
export type TeamId = 0 | 1;

export const SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'];
export const RANKS: readonly Rank[] = ['A', '10', 'K', 'Q', 'J', '9'];

// Trick-taking rank: higher value wins
export const RANK_VALUE: Record<Rank, number> = {
  'A': 6, '10': 5, 'K': 4, 'Q': 3, 'J': 2, '9': 1,
};

// Seats 0 & 2 are team 0; seats 1 & 3 are team 1
export function seatTeam(seat: Seat): TeamId {
  return (seat % 2) as TeamId;
}

export function partnerOf(seat: Seat): Seat {
  return ((seat + 2) % 4) as Seat;
}

export function leftOf(seat: Seat): Seat {
  return ((seat + 1) % 4) as Seat;
}

// A single card. The deck has 48 cards: 2 copies of each of 24 unique (suit, rank) pairs.
// id uniquely identifies each physical card (0–47).
export interface Card {
  suit: Suit;
  rank: Rank;
  id: number;
}

export type Hand = Card[]; // 12 cards per player

// ─── Bidding ─────────────────────────────────────────────────────────────────

export interface BidState {
  currentBid: number;          // 0 means no bid placed yet (below min)
  highBidderSeat: Seat | null;
  passed: [boolean, boolean, boolean, boolean];
  currentTurn: Seat;
  complete: boolean;
  // Each seat's last action: null = hasn't acted, number = their current bid, 'pass' = passed
  bidsBySeat: [number | 'pass' | null, number | 'pass' | null, number | 'pass' | null, number | 'pass' | null];
}

// ─── Pass ─────────────────────────────────────────────────────────────────────

export type PassPhase = 'partner_sending' | 'winner_returning' | 'complete';

export interface PassState {
  phase: PassPhase;
  partnerCards: Card[] | null;  // 4 cards partner sent to winner
  returnCards: Card[] | null;   // 4 cards winner sent back
}

// ─── Meld ─────────────────────────────────────────────────────────────────────

export interface MeldBreakdown {
  run: number;          // 0 or 15 (house rule: double run also 15)
  royalMarriage: number; // 0 or 4 (only if no run)
  marriages: number;    // 2 per non-trump K+Q pair
  acesAround: number;   // 0 or 10
  kingsAround: number;  // 0 or 8
  queensAround: number; // 0 or 6
  jacksAround: number;  // 0 or 4
  pinochle: number;     // 0 = none, 4 = single (Q♠ + J♦), 40 = double (both Q♠ + both J♦)
  nineOfTrump: number;  // 1 per 9 of trump (dix)
  allEightNines: boolean; // true if player holds all eight 9s — automatic team win
  total: number;
}

export type MeldBySeat = [MeldBreakdown, MeldBreakdown, MeldBreakdown, MeldBreakdown];

// ─── Tricks ───────────────────────────────────────────────────────────────────

export interface PlayedCard {
  seat: Seat;
  card: Card;
}

export interface TrickRecord {
  trickNumber: number;
  leadSeat: Seat;
  plays: PlayedCard[];
  winnerSeat: Seat;
}

export interface TrickState {
  trickNumber: number;      // 1-based
  leadSeat: Seat;
  currentTurn: Seat;
  plays: PlayedCard[];      // cards played to the current (incomplete) trick
  completed: TrickRecord[]; // all finished tricks this hand
}

// ─── Hand / Game ──────────────────────────────────────────────────────────────

export type GamePhase =
  | 'dealing_for_partnerships'
  | 'bidding'
  | 'naming_trump'
  | 'partner_passing'
  | 'winner_returning'
  | 'meld'
  | 'trick_play'
  | 'hand_complete'
  | 'game_complete';

export interface PlayerInfo {
  seat: Seat;
  name: string;
  isBot: boolean;
  botDifficulty?: 'easy' | 'medium' | 'hard';
}

export interface HandState {
  handNumber: number;
  dealerSeat: Seat;
  hands: [Hand, Hand, Hand, Hand];
  bidState: BidState;
  trumpSuit: Suit | null;
  passState: PassState | null;
  meldBySeat: MeldBySeat | null;
  trickState: TrickState | null;
}

export interface HandResult {
  handNumber: number;
  dealerSeat: Seat;
  bidWinnerSeat: Seat;
  bidAmount: number;
  trumpSuit: Suit;
  meldBySeat: MeldBySeat;
  countersByTeam: [number, number];   // trick counters earned (A/10/K = 1 pt each)
  teamTookTrick: [boolean, boolean];  // did each team win ≥1 trick?
  meldByTeam: [number, number];       // 0 if team took no tricks (must-take-a-trick rule)
  handScoreByTeam: [number, number];  // negative for the set team
  bidTeamMade: boolean;
}

export interface GameState {
  phase: GamePhase;
  roomCode: string;
  players: [PlayerInfo, PlayerInfo, PlayerInfo, PlayerInfo];
  scores: [number, number];   // running totals [team0, team1]
  dealerSeat: Seat;
  handNumber: number;
  currentHand: HandState | null;
  handHistory: HandResult[];
  winnerTeam: TeamId | null;
  winReason: 'score' | 'all_eight_nines' | null;
}

// ─── Errors ───────────────────────────────────────────────────────────────────

export class PinochleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PinochleError';
  }
}
