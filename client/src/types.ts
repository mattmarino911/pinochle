// Client-side types mirroring the server's ScopedGameView and LobbyView.
// Kept local so the client has no build-time dependency on the server package.

export type Suit = 'S' | 'H' | 'D' | 'C';
export type Rank = 'A' | '10' | 'K' | 'Q' | 'J' | '9';
export type Seat = 0 | 1 | 2 | 3;
export type TeamId = 0 | 1;
export type PassPhase = 'partner_sending' | 'winner_returning' | 'complete';
export type BotDifficulty = 'easy' | 'medium' | 'hard';

export interface Card {
  suit: Suit;
  rank: Rank;
  id: number;
}

export interface SeatInfo {
  seat: Seat;
  name: string;
  type: 'human' | 'bot';
  cardCount: number;
  connected: boolean;
}

export interface MeldBreakdown {
  run: number;
  royalMarriage: number;
  marriages: number;
  acesAround: number;
  kingsAround: number;
  queensAround: number;
  jacksAround: number;
  pinochle: number;
  nineOfTrump: number;
  allEightNines: boolean;
  total: number;
}

export type MeldBySeat = [MeldBreakdown, MeldBreakdown, MeldBreakdown, MeldBreakdown];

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

export interface PublicTrickState {
  trickNumber: number;
  leadSeat: Seat;
  currentTurn: Seat;
  plays: PlayedCard[];
  completedTricks: TrickRecord[];
}

export interface BidStateView {
  currentBid: number;
  highBidderSeat: Seat | null;
  passed: [boolean, boolean, boolean, boolean];
  currentTurn: Seat;
  complete: boolean;
  bidsBySeat: [number | 'pass' | null, number | 'pass' | null, number | 'pass' | null, number | 'pass' | null];
}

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

export interface HandResult {
  handNumber: number;
  dealerSeat: Seat;
  bidWinnerSeat: Seat;
  bidAmount: number;
  trumpSuit: Suit;
  meldBySeat: MeldBySeat;
  countersByTeam: [number, number];
  teamTookTrick: [boolean, boolean];
  meldByTeam: [number, number];
  handScoreByTeam: [number, number];
  bidTeamMade: boolean;
}

export interface ScopedGameView {
  phase: GamePhase;
  roomCode: string;
  seats: SeatInfo[];
  mySeat: Seat;
  myHand: Card[];
  scores: [number, number];
  dealerSeat: Seat;
  handNumber: number;
  bidState: BidStateView | null;
  trumpSuit: Suit | null;
  passPhase: PassPhase | null;
  partnerPassedCardIds: number[];
  meldBySeat: MeldBySeat | null;
  meldDeclaredBy: [boolean, boolean, boolean, boolean];
  meldDisplayCards: [Card[], Card[], Card[], Card[]];
  trickState: PublicTrickState | null;
  handHistory: HandResult[];
  winnerTeam: TeamId | null;
  winReason: 'score' | 'all_eight_nines' | null;
  winningScore: number;
}

export interface LobbyView {
  roomCode: string;
  seats: { seat: Seat; name: string; type: 'human' | 'bot' | 'empty'; connected: boolean }[];
  isHost: boolean;
  botDifficulty: BotDifficulty;
  winningScore: number;
}

// Utility
export function suitSymbol(suit: Suit): string {
  return { S: '♠', H: '♥', D: '♦', C: '♣' }[suit];
}

export function suitColor(suit: Suit): string {
  return suit === 'H' || suit === 'D' ? 'text-red-600' : 'text-gray-900';
}

export function teamName(team: TeamId, mySeat: Seat): string {
  const myTeam = mySeat % 2 === 0 ? 0 : 1;
  return team === myTeam ? 'Us' : 'Them';
}

// Given mySeat, map another seat to a relative position.
export type RelPos = 'bottom' | 'right' | 'top' | 'left';
export function relPos(mySeat: Seat, targetSeat: Seat): RelPos {
  const p = ((targetSeat - mySeat + 4) % 4) as 0 | 1 | 2 | 3;
  return (['bottom', 'right', 'top', 'left'] as const)[p];
}
