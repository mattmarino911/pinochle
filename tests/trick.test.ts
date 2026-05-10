import { describe, it, expect } from 'vitest';
import { getLegalCards, resolveTrickWinner } from '../src/engine/trick.js';
import { Card, PlayedCard, Suit } from '../src/engine/types.js';

let nextId = 0;
function card(rank: Card['rank'], suit: Suit): Card {
  return { rank, suit, id: nextId++ };
}
function played(seat: 0 | 1 | 2 | 3, c: Card): PlayedCard {
  return { seat, card: c };
}

const TRUMP: Suit = 'S';

describe('getLegalCards', () => {
  it('on lead, any card is legal', () => {
    const hand = [card('A', 'S'), card('K', 'H'), card('9', 'D')];
    expect(getLegalCards(hand, [], TRUMP)).toHaveLength(3);
  });

  it('must follow led suit (returns all in-suit cards when none can beat)', () => {
    // A♥ led; hand has K♥ and 9♥ — neither beats A♥, so both are legal
    const hand = [card('K', 'H'), card('9', 'H'), card('A', 'D')];
    const trick = [played(0, card('A', 'H'))];
    const legal = getLegalCards(hand, trick, TRUMP);
    expect(legal.every(c => c.suit === 'H')).toBe(true);
    expect(legal).toHaveLength(2);
  });

  it('must beat when following suit if able', () => {
    // Led K♥, hand has A♥ and 9♥ — must play A♥
    const a = card('A', 'H');
    const nine = card('9', 'H');
    const hand = [a, nine, card('9', 'D')];
    const trick = [played(0, card('K', 'H'))];
    const legal = getLegalCards(hand, trick, TRUMP);
    expect(legal).toHaveLength(1);
    expect(legal[0]!.rank).toBe('A');
  });

  it('if cannot beat led suit, any led-suit card is legal', () => {
    // Led A♥, hand has K♥ and 9♥ — either is fine
    const hand = [card('K', 'H'), card('9', 'H')];
    const trick = [played(0, card('A', 'H'))];
    const legal = getLegalCards(hand, trick, TRUMP);
    expect(legal).toHaveLength(2);
    expect(legal.every(c => c.suit === 'H')).toBe(true);
  });

  it('must trump when cannot follow suit', () => {
    const hand = [card('9', 'S'), card('A', 'D')]; // 9♠ is trump
    const trick = [played(0, card('A', 'H'))];
    const legal = getLegalCards(hand, trick, TRUMP);
    expect(legal).toHaveLength(1);
    expect(legal[0]!.suit).toBe('S');
  });

  it('must play higher trump if trump already led and able', () => {
    const lowTrump = card('9', 'S');
    const highTrump = card('A', 'S');
    const hand = [lowTrump, highTrump, card('K', 'D')];
    const trick = [played(0, card('J', 'S'))]; // J♠ trump led
    const legal = getLegalCards(hand, trick, TRUMP);
    // A♠ beats J♠; 9♠ does not — only A♠ is legal
    expect(legal).toHaveLength(1);
    expect(legal[0]!.rank).toBe('A');
  });

  it('if cannot beat existing trump, any trump is legal', () => {
    const hand = [card('9', 'S'), card('J', 'S'), card('K', 'H')];
    const trick = [played(0, card('A', 'S'))]; // A♠ trump in trick
    const legal = getLegalCards(hand, trick, TRUMP);
    // Cannot beat A♠ — any trump ok
    expect(legal).toHaveLength(2);
    expect(legal.every(c => c.suit === 'S')).toBe(true);
  });

  it('can play any card when void in led suit and no trump', () => {
    const hand = [card('K', 'D'), card('9', 'C')];
    const trick = [played(0, card('A', 'H'))]; // led ♥, hand has no ♥ and no ♠ (trump)
    const legal = getLegalCards(hand, trick, TRUMP);
    expect(legal).toHaveLength(2);
  });
});

describe('resolveTrickWinner', () => {
  it('highest card of led suit wins with no trump', () => {
    const plays: PlayedCard[] = [
      played(0, card('J', 'H')),
      played(1, card('A', 'H')),
      played(2, card('K', 'H')),
      played(3, card('9', 'H')),
    ];
    expect(resolveTrickWinner(plays, TRUMP)).toBe(1);
  });

  it('trump beats non-trump regardless of rank', () => {
    const plays: PlayedCard[] = [
      played(0, card('A', 'H')),
      played(1, card('9', 'S')), // trump
      played(2, card('K', 'H')),
      played(3, card('Q', 'H')),
    ];
    expect(resolveTrickWinner(plays, TRUMP)).toBe(1);
  });

  it('highest trump wins when multiple trump played', () => {
    const plays: PlayedCard[] = [
      played(0, card('A', 'H')),
      played(1, card('9', 'S')),
      played(2, card('A', 'S')),
      played(3, card('K', 'S')),
    ];
    expect(resolveTrickWinner(plays, TRUMP)).toBe(2);
  });

  it('first played wins when two identical cards played (e.g., both A♠)', () => {
    const a1 = { rank: 'A' as const, suit: 'S' as const, id: 100 };
    const a2 = { rank: 'A' as const, suit: 'S' as const, id: 101 };
    const plays: PlayedCard[] = [
      played(0, a1),
      played(1, card('K', 'H')),
      played(2, a2),
      played(3, card('Q', 'H')),
    ];
    // Seat 0 played first A♠, seat 2 played second — seat 0 wins
    expect(resolveTrickWinner(plays, TRUMP)).toBe(0);
  });

  it('off-suit non-led card cannot win', () => {
    const plays: PlayedCard[] = [
      played(0, card('A', 'H')),  // led
      played(1, card('A', 'D')),  // off-suit, irrelevant
      played(2, card('K', 'H')),
      played(3, card('Q', 'H')),
    ];
    expect(resolveTrickWinner(plays, TRUMP)).toBe(0); // A♥ wins
  });
});
