// Client-side meld scorer — mirrors src/engine/meld.ts exactly.
// Used to compute a live point total as the player selects cards.

import type { Card, Suit } from './types';

const SUITS: Suit[] = ['S', 'H', 'D', 'C'];

type CountMap = Record<Suit, Record<string, number>>;

function buildCounts(cards: Card[]): CountMap {
  const c: CountMap = { S: {}, H: {}, D: {}, C: {} };
  for (const card of cards) {
    c[card.suit][card.rank] = (c[card.suit][card.rank] ?? 0) + 1;
  }
  return c;
}

function cnt(c: CountMap, suit: Suit, rank: string): number {
  return c[suit][rank] ?? 0;
}

function scoreRun(c: CountMap, trump: Suit): number {
  return ['A', '10', 'K', 'Q', 'J'].every(r => cnt(c, trump, r) >= 1) ? 15 : 0;
}

function scoreRoyalMarriage(c: CountMap, trump: Suit): number {
  return cnt(c, trump, 'K') >= 1 && cnt(c, trump, 'Q') >= 1 ? 4 : 0;
}

function scoreMarriages(c: CountMap, trump: Suit): number {
  let total = 0;
  for (const suit of SUITS) {
    if (suit === trump) continue;
    total += Math.min(cnt(c, suit, 'K'), cnt(c, suit, 'Q')) * 2;
  }
  return total;
}

function scoreAround(c: CountMap, rank: string, points: number): number {
  return SUITS.every(s => cnt(c, s, rank) >= 1) ? points : 0;
}

function scorePinochle(c: CountMap): number {
  const qs = cnt(c, 'S', 'Q');
  const jd = cnt(c, 'D', 'J');
  if (qs >= 2 && jd >= 2) return 40;
  if (qs >= 1 && jd >= 1) return 4;
  return 0;
}

/** Score the meld value of a subset of cards given the trump suit. */
export function scoreMeldCards(cards: Card[], trump: Suit): number {
  if (cards.length === 0) return 0;
  const c = buildCounts(cards);
  const run = scoreRun(c, trump);
  const royalMarriage = run === 0 ? scoreRoyalMarriage(c, trump) : 0;
  const marriages = scoreMarriages(c, trump);
  const acesAround = scoreAround(c, 'A', 10);
  const kingsAround = scoreAround(c, 'K', 8);
  const queensAround = scoreAround(c, 'Q', 6);
  const jacksAround = scoreAround(c, 'J', 4);
  const pinochle = scorePinochle(c);
  const nineOfTrump = cnt(c, trump, '9');
  return run + royalMarriage + marriages + acesAround + kingsAround + queensAround + jacksAround + pinochle + nineOfTrump;
}
