import {
  Card, Hand, PinochleError, PlayedCard, RANK_VALUE,
  Seat, Suit, TrickRecord, TrickState, leftOf, seatTeam,
} from './types.js';

// ─── Public API ───────────────────────────────────────────────────────────────

export function initTrickState(leadSeat: Seat): TrickState {
  return {
    trickNumber: 1,
    leadSeat,
    currentTurn: leadSeat,
    plays: [],
    completed: [],
  };
}

// Return the subset of hand cards that are legal to play given the current trick.
//
// Rules (in priority order):
//  1. Must follow led suit if able.
//     1a. If following led suit, must play a card that beats the current high
//         of that suit, if one exists. (Open Q1 — implementing as YES per PRD default.)
//  2. Cannot follow suit → must play trump if able.
//     2a. If trump is in the trick, must play a trump higher than the current
//         high trump, if one exists.
//  3. Cannot follow or trump → any card.
export function getLegalCards(
  hand: Hand,
  trick: PlayedCard[],
  trump: Suit,
): Card[] {
  if (trick.length === 0) return [...hand]; // lead: any card

  const ledSuit = trick[0]!.card.suit;
  const inSuit = hand.filter(c => c.suit === ledSuit);

  if (inSuit.length > 0) {
    // Must follow led suit; must beat if possible (Q1: YES)
    const currentHighLedRank = highestRankInTrick(trick, ledSuit);
    const beating = inSuit.filter(
      c => RANK_VALUE[c.rank] > (currentHighLedRank ?? -1),
    );
    return beating.length > 0 ? beating : inSuit;
  }

  // Cannot follow suit — must trump
  const trumpCards = hand.filter(c => c.suit === trump);
  if (trumpCards.length > 0) {
    const currentHighTrumpRank = highestRankInTrick(trick, trump);
    if (currentHighTrumpRank !== null) {
      const beating = trumpCards.filter(
        c => RANK_VALUE[c.rank] > currentHighTrumpRank,
      );
      return beating.length > 0 ? beating : trumpCards;
    }
    return trumpCards;
  }

  // No suit, no trump — anything goes
  return [...hand];
}

// Play a card to the current trick. Validates legality and advances state.
export function playCard(
  state: TrickState,
  hands: [Hand, Hand, Hand, Hand],
  seat: Seat,
  cardId: number,
  trump: Suit,
): { trickState: TrickState; hands: [Hand, Hand, Hand, Hand] } {
  if (state.currentTurn !== seat) {
    throw new PinochleError(`It is seat ${state.currentTurn}'s turn, not seat ${seat}`);
  }

  const hand = hands[seat];
  const card = hand.find(c => c.id === cardId);
  if (!card) throw new PinochleError(`Card id ${cardId} not in seat ${seat}'s hand`);

  const legal = getLegalCards(hand, state.plays, trump);
  if (!legal.some(c => c.id === cardId)) {
    throw new PinochleError(illegalMoveMessage(hand, state.plays, trump, card));
  }

  const newPlay: PlayedCard = { seat, card };
  const newPlays = [...state.plays, newPlay];
  const newHand = hand.filter(c => c.id !== cardId);
  const newHands = [...hands] as [Hand, Hand, Hand, Hand];
  newHands[seat] = newHand;

  if (newPlays.length < 4) {
    // Play goes clockwise: the next seat is the one to the visual LEFT (seat - 1 mod 4).
    const nextTurn = ((seat + 3) % 4) as Seat;
    return {
      trickState: { ...state, plays: newPlays, currentTurn: nextTurn },
      hands: newHands,
    };
  }

  // Trick complete — resolve winner
  const winnerSeat = resolveTrickWinner(newPlays, trump);
  const record: TrickRecord = {
    trickNumber: state.trickNumber,
    leadSeat: state.leadSeat,
    plays: newPlays,
    winnerSeat,
  };
  const completed = [...state.completed, record];

  // If more tricks remain, open the next one
  const nextTrickState: TrickState = {
    trickNumber: state.trickNumber + 1,
    leadSeat: winnerSeat,
    currentTurn: winnerSeat,
    plays: [],
    completed,
  };

  return { trickState: nextTrickState, hands: newHands };
}

// Whether all 12 tricks have been played.
export function isTrickPlayComplete(state: TrickState): boolean {
  return state.completed.length === 12 && state.plays.length === 0;
}

// Count tricks won by each team.
export function tricksByTeam(completed: TrickRecord[]): [number, number] {
  const t: [number, number] = [0, 0];
  for (const trick of completed) {
    t[seatTeam(trick.winnerSeat)]++;
  }
  return t;
}

// ─── Trick winner resolution ──────────────────────────────────────────────────

// Highest trump wins. If no trump, highest card of led suit wins.
// Tie (identical cards): first played wins.
export function resolveTrickWinner(plays: PlayedCard[], trump: Suit): Seat {
  const ledSuit = plays[0]!.card.suit;

  let winningPlay = plays[0]!;
  for (let i = 1; i < plays.length; i++) {
    const p = plays[i]!;
    if (beats(p.card, winningPlay.card, ledSuit, trump)) {
      winningPlay = p;
    }
  }
  return winningPlay.seat;
}

// Does `challenger` beat `current` given the led suit and trump?
function beats(challenger: Card, current: Card, ledSuit: Suit, trump: Suit): boolean {
  const challengerIsTrump = challenger.suit === trump;
  const currentIsTrump = current.suit === trump;

  if (challengerIsTrump && !currentIsTrump) return true;
  if (!challengerIsTrump && currentIsTrump) return false;

  // Both trump or both non-trump
  if (challenger.suit !== current.suit) return false; // off-suit non-trump can't beat

  // Same suit — higher rank wins; equal rank: first played wins (challenger is later → false)
  return RANK_VALUE[challenger.rank] > RANK_VALUE[current.rank];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

// Returns the RANK_VALUE of the highest card of `suit` in the trick, or null if none.
function highestRankInTrick(trick: PlayedCard[], suit: Suit): number | null {
  let best: number | null = null;
  for (const p of trick) {
    if (p.card.suit === suit) {
      const v = RANK_VALUE[p.card.rank];
      if (best === null || v > best) best = v;
    }
  }
  return best;
}

function illegalMoveMessage(hand: Hand, trick: PlayedCard[], trump: Suit, attempted: Card): string {
  if (trick.length === 0) return 'Illegal card';
  const ledSuit = trick[0]!.card.suit;
  const inSuit = hand.filter(c => c.suit === ledSuit);
  if (inSuit.length > 0) {
    const h = highestRankInTrick(trick, ledSuit);
    const canBeat = inSuit.some(c => RANK_VALUE[c.rank] > (h ?? -1));
    if (canBeat) return `Must beat: play a higher ${ledSuit} card`;
    return `Must follow suit: play a ${ledSuit} card`;
  }
  const trumpCards = hand.filter(c => c.suit === trump);
  if (trumpCards.length > 0) {
    const h = highestRankInTrick(trick, trump);
    if (h !== null) {
      const canBeat = trumpCards.some(c => RANK_VALUE[c.rank] > h);
      if (canBeat) return 'Must trump higher: play a higher trump card';
    }
    return 'Must trump: play a trump card';
  }
  return 'Illegal card';
}
