import { Card, Hand, Rank, RANKS, Seat, Suit, SUITS } from './types.js';

// Creates the 48-card pinochle deck: 2 copies of each (suit × rank) combination.
export function createDeck(): Card[] {
  const cards: Card[] = [];
  let id = 0;
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      cards.push({ suit, rank, id: id++ });
      cards.push({ suit, rank, id: id++ });
    }
  }
  return cards; // 48 cards
}

// Seeded LCG so tests are deterministic. Pass undefined for crypto-random.
export function makePrng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

export function shuffle(deck: Card[], rng: () => number = Math.random): Card[] {
  const d = [...deck];
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [d[i], d[j]] = [d[j]!, d[i]!];
  }
  return d;
}

// Deal 12 cards to each of 4 players using the standard 4-4-4 pattern.
// Returns the 4 hands in seat order.
export function dealHands(deck: Card[]): [Hand, Hand, Hand, Hand] {
  if (deck.length !== 48) throw new Error(`Expected 48-card deck, got ${deck.length}`);
  const hands: [Hand, Hand, Hand, Hand] = [[], [], [], []];
  let pos = 0;
  // Three rounds of 4 cards to each seat
  for (let round = 0; round < 3; round++) {
    for (let seat = 0; seat < 4; seat++) {
      for (let c = 0; c < 4; c++) {
        hands[seat as Seat]!.push(deck[pos++]!);
      }
    }
  }
  return hands;
}

// Sort a hand: by suit order (S H D C), then by rank value descending within suit.
export function sortHand(hand: Hand): Hand {
  const suitOrder: Record<Suit, number> = { S: 0, H: 1, D: 2, C: 3 };
  const rankOrder: Record<Rank, number> = { A: 0, '10': 1, K: 2, Q: 3, J: 4, '9': 5 };
  return [...hand].sort((a, b) => {
    const sd = suitOrder[a.suit] - suitOrder[b.suit];
    if (sd !== 0) return sd;
    return rankOrder[a.rank] - rankOrder[b.rank];
  });
}

export function cardLabel(card: Card): string {
  const suitSymbol: Record<Suit, string> = { S: '♠', H: '♥', D: '♦', C: '♣' };
  return `${card.rank}${suitSymbol[card.suit]}`;
}
