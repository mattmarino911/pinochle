import { Card, Seat } from './types.js';
import { createDeck, makePrng, shuffle } from './deck.js';

export interface PartnershipResult {
  // team 0: seats that will be placed at positions 0 & 2
  // team 1: seats that will be placed at positions 1 & 3
  team0: [number, number]; // original player indices
  team1: [number, number];
  jackDealOrder: { playerIndex: number; card: Card }[]; // for display/log
}

// Deal cards one at a time, clockwise starting at startSeat (player index 0–3),
// until two jacks have been seen. Those two players are team 0; the others are team 1.
// Returns the partnership assignment and the sequence of cards flipped.
export function dealForPartnerships(seed?: number): PartnershipResult {
  const rng = seed !== undefined ? makePrng(seed) : Math.random;
  const deck = shuffle(createDeck(), rng);

  const jackReceivers: number[] = [];
  const dealOrder: { playerIndex: number; card: Card }[] = [];

  let pos = 0;
  while (jackReceivers.length < 2 && pos < deck.length) {
    const seatIndex = pos % 4;
    const card = deck[pos]!;
    dealOrder.push({ playerIndex: seatIndex, card });
    if (card.rank === 'J') {
      jackReceivers.push(seatIndex);
    }
    pos++;
  }

  if (jackReceivers.length < 2) throw new Error('Deck exhausted before finding 2 jacks');

  const team0Players = jackReceivers as [number, number];
  const team1Players = ([0, 1, 2, 3].filter(i => !team0Players.includes(i))) as [number, number];

  return { team0: team0Players, team1: team1Players, jackDealOrder: dealOrder };
}

// Given a partnership result, produce a seat-assignment map.
// team0 players go to seats 0 and 2; team1 players go to seats 1 and 3.
// The first jack receiver in each team gets the lower seat number.
export function assignSeats(result: PartnershipResult): Map<number, Seat> {
  const map = new Map<number, Seat>();
  map.set(result.team0[0], 0);
  map.set(result.team0[1], 2);
  map.set(result.team1[0], 1);
  map.set(result.team1[1], 3);
  return map;
}
