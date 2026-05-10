import { Card, Hand, PassState, PinochleError, Seat, partnerOf } from './types.js';

const PASS_COUNT = 4;

export function initPassState(): PassState {
  return { phase: 'partner_sending', partnerCards: null, returnCards: null };
}

// Partner sends 4 cards to the bid winner. Returns updated hands and pass state.
export function partnerSendCards(
  state: PassState,
  hands: [Hand, Hand, Hand, Hand],
  partnerSeat: Seat,
  winnerSeat: Seat,
  cardIds: number[],
): { passState: PassState; hands: [Hand, Hand, Hand, Hand] } {
  if (state.phase !== 'partner_sending') {
    throw new PinochleError('Not in partner_sending phase');
  }
  if (partnerSeat !== partnerOf(winnerSeat)) {
    throw new PinochleError('Seat is not the bid winner\'s partner');
  }
  validateCardSelection(hands[partnerSeat], cardIds);

  const { kept, sent } = splitHand(hands[partnerSeat], cardIds);
  const winnerHand = [...hands[winnerSeat], ...sent];

  const newHands = [...hands] as [Hand, Hand, Hand, Hand];
  newHands[partnerSeat] = kept;
  newHands[winnerSeat] = winnerHand;

  return {
    passState: { phase: 'winner_returning', partnerCards: sent, returnCards: null },
    hands: newHands,
  };
}

// Bid winner returns 4 cards back to partner. Returns updated hands and pass state.
export function winnerReturnCards(
  state: PassState,
  hands: [Hand, Hand, Hand, Hand],
  winnerSeat: Seat,
  cardIds: number[],
): { passState: PassState; hands: [Hand, Hand, Hand, Hand] } {
  if (state.phase !== 'winner_returning') {
    throw new PinochleError('Not in winner_returning phase');
  }
  validateCardSelection(hands[winnerSeat], cardIds);

  const partnerSeat = partnerOf(winnerSeat);
  const { kept, sent } = splitHand(hands[winnerSeat], cardIds);
  const partnerHand = [...hands[partnerSeat], ...sent];

  const newHands = [...hands] as [Hand, Hand, Hand, Hand];
  newHands[winnerSeat] = kept;
  newHands[partnerSeat] = partnerHand;

  // Validate both hands are back to 12
  if (kept.length !== 12 || partnerHand.length !== 12) {
    throw new PinochleError('Each player must have exactly 12 cards after the pass');
  }

  return {
    passState: { phase: 'complete', partnerCards: state.partnerCards, returnCards: sent },
    hands: newHands,
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function validateCardSelection(hand: Hand, cardIds: number[]): void {
  if (cardIds.length !== PASS_COUNT) {
    throw new PinochleError(`Must select exactly ${PASS_COUNT} cards, got ${cardIds.length}`);
  }
  const handIds = new Set(hand.map(c => c.id));
  for (const id of cardIds) {
    if (!handIds.has(id)) throw new PinochleError(`Card id ${id} not in hand`);
  }
  const unique = new Set(cardIds);
  if (unique.size !== cardIds.length) throw new PinochleError('Duplicate card ids in selection');
}

function splitHand(hand: Hand, sendIds: number[]): { kept: Hand; sent: Card[] } {
  const sendSet = new Set(sendIds);
  const kept: Hand = [];
  const sent: Card[] = [];
  for (const card of hand) {
    if (sendSet.has(card.id)) sent.push(card);
    else kept.push(card);
  }
  return { kept, sent };
}
