import { Card, Hand, MeldBreakdown, MeldBySeat, Suit, SUITS } from './types.js';

// ─── Public API ───────────────────────────────────────────────────────────────

export function scoreMeld(hand: Hand, trump: Suit): MeldBreakdown {
  const counts = buildCounts(hand);

  const run = scoreRun(counts, trump);
  const royalMarriage = run === 0 ? scoreRoyalMarriage(counts, trump) : 0;
  const marriages = scoreMarriages(counts, trump);
  const acesAround = scoreAround(counts, 'A', 10);
  const kingsAround = scoreAround(counts, 'K', 8);
  const queensAround = scoreAround(counts, 'Q', 6);
  const jacksAround = scoreAround(counts, 'J', 4);
  const pinochle = scorePinochle(counts);
  const nineOfTrump = count(counts, trump, '9'); // 1 pt per 9 of trump (dix)
  const allEightNines = hasAllEightNines(hand);   // house rule: instant win

  const total =
    run + royalMarriage + marriages +
    acesAround + kingsAround + queensAround + jacksAround +
    pinochle + nineOfTrump;

  return {
    run, royalMarriage, marriages,
    acesAround, kingsAround, queensAround, jacksAround,
    pinochle, nineOfTrump, allEightNines,
    total,
  };
}

// Returns true if the hand contains both copies of the 9 in every suit —
// i.e. all eight 9s in the deck. House rule: this is an automatic team win.
export function hasAllEightNines(hand: Hand): boolean {
  return SUITS.every(suit => hand.filter(c => c.suit === suit && c.rank === '9').length >= 2);
}

export function scoreMeldBySeat(
  hands: [Hand, Hand, Hand, Hand],
  trump: Suit,
): MeldBySeat {
  return [
    scoreMeld(hands[0], trump),
    scoreMeld(hands[1], trump),
    scoreMeld(hands[2], trump),
    scoreMeld(hands[3], trump),
  ];
}

// ─── Count helpers ────────────────────────────────────────────────────────────

// counts[suit][rank] = how many copies of that card are in the hand (0, 1, or 2)
type CountMap = Record<Suit, Record<string, number>>;

function buildCounts(hand: Hand): CountMap {
  const counts: CountMap = { S: {}, H: {}, D: {}, C: {} };
  for (const card of hand) {
    counts[card.suit][card.rank] = (counts[card.suit][card.rank] ?? 0) + 1;
  }
  return counts;
}

function count(c: CountMap, suit: Suit, rank: string): number {
  return c[suit][rank] ?? 0;
}

// ─── Run ─────────────────────────────────────────────────────────────────────

// Run = A 10 K Q J of trump. House rule: double run also scores 15 (not 30).
function scoreRun(c: CountMap, trump: Suit): number {
  const runRanks = ['A', '10', 'K', 'Q', 'J'];
  const hasRun = runRanks.every(r => count(c, trump, r) >= 1);
  return hasRun ? 15 : 0;
}

// ─── Royal marriage ───────────────────────────────────────────────────────────

// K + Q of trump = 4. Only scored when there is no run (the run subsumes it).
function scoreRoyalMarriage(c: CountMap, trump: Suit): number {
  const k = count(c, trump, 'K');
  const q = count(c, trump, 'Q');
  if (k >= 1 && q >= 1) return 4;
  return 0;
}

// ─── Common marriages ─────────────────────────────────────────────────────────

// K + Q in each non-trump suit. 2 points per pair.
function scoreMarriages(c: CountMap, trump: Suit): number {
  let total = 0;
  for (const suit of SUITS) {
    if (suit === trump) continue;
    const pairs = Math.min(count(c, suit, 'K'), count(c, suit, 'Q'));
    total += pairs * 2;
  }
  return total;
}

// ─── Around melds ─────────────────────────────────────────────────────────────

// One card of `rank` in each of the 4 suits = around. 100 / 80 / 60 / 40.
// Cards used in runs or marriages can also contribute to around melds.
function scoreAround(c: CountMap, rank: string, points: number): number {
  const hasAll = SUITS.every(s => count(c, s, rank) >= 1);
  return hasAll ? points : 0;
}

// ─── Meld card identification ─────────────────────────────────────────────────

// Returns the cards from `hand` that participate in at least one meld combo.
// Used server-side so bots can show their meld cards.
export function getMeldCards(hand: Hand, trump: Suit): Card[] {
  const ids = new Set<number>();
  const by = (s: Suit, r: string): Card[] => hand.filter(c => c.suit === s && c.rank === r);
  const pick = (s: Suit, r: string): Card | undefined => by(s, r)[0];

  // Run
  const runRanks = ['A', '10', 'K', 'Q', 'J'];
  const hasRun = runRanks.every(r => by(trump, r).length >= 1);
  if (hasRun) runRanks.forEach(r => { const c = pick(trump, r); if (c) ids.add(c.id); });

  // Royal marriage (only if no run)
  if (!hasRun) {
    const k = pick(trump, 'K'), q = pick(trump, 'Q');
    if (k && q) { ids.add(k.id); ids.add(q.id); }
  }

  // Common marriages
  for (const s of SUITS) {
    if (s === trump) continue;
    const k = pick(s, 'K'), q = pick(s, 'Q');
    if (k && q) { ids.add(k.id); ids.add(q.id); }
  }

  // Around melds
  for (const rank of ['A', 'K', 'Q', 'J']) {
    if (SUITS.every(s => by(s, rank).length >= 1))
      SUITS.forEach(s => { const c = pick(s, rank); if (c) ids.add(c.id); });
  }

  // Single or double pinochle (Q♠ + J♦)
  const qs = by('S', 'Q'), jd = by('D', 'J');
  const pinochleCount = Math.min(qs.length, jd.length);
  qs.slice(0, pinochleCount).forEach(c => ids.add(c.id));
  jd.slice(0, pinochleCount).forEach(c => ids.add(c.id));

  // 9 of trump (dix)
  by(trump, '9').forEach(c => ids.add(c.id));

  return hand.filter(c => ids.has(c.id));
}

// ─── Pinochle ─────────────────────────────────────────────────────────────────

// Single pinochle (Q♠ + J♦) = 4 pts. Double (both Q♠ + both J♦) = 40 pts.
function scorePinochle(c: CountMap): number {
  const qs = count(c, 'S', 'Q');
  const jd = count(c, 'D', 'J');
  if (qs >= 2 && jd >= 2) return 40;
  if (qs >= 1 && jd >= 1) return 4;
  return 0;
}
