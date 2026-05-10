import { describe, it, expect } from 'vitest';
import { scoreMeld } from '../src/engine/meld.js';
import { Card, Suit } from '../src/engine/types.js';

// Helper: build a hand from shorthand strings like ['AS', 'KS', 'QS']
// Format: rank + suit (A, 10, K, Q, J, 9 + S, H, D, C)
function makeCards(specs: string[]): Card[] {
  return specs.map((spec, i) => {
    const rank = spec.slice(0, -1);
    const suit = spec.slice(-1) as Suit;
    return { rank: rank as Card['rank'], suit, id: i };
  });
}

const TRUMP: Suit = 'S';

describe('meld scoring', () => {
  it('run in trump scores 15', () => {
    const hand = makeCards(['AS', '10S', 'KS', 'QS', 'JS', 'AH', 'AH', 'AD', 'AC', '9S', '9H', '9D']);
    const m = scoreMeld(hand, TRUMP);
    expect(m.run).toBe(15);
  });

  it('double run still scores 15 (house rule)', () => {
    const hand = makeCards(['AS', 'AS', '10S', '10S', 'KS', 'KS', 'QS', 'QS', 'JS', 'JS', '9H', '9D']);
    const m = scoreMeld(hand, TRUMP);
    expect(m.run).toBe(15);
  });

  it('run suppresses royal marriage', () => {
    const hand = makeCards(['AS', '10S', 'KS', 'QS', 'JS', 'AH', 'AH', 'AD', 'AC', '9S', '9H', '9D']);
    const m = scoreMeld(hand, TRUMP);
    expect(m.royalMarriage).toBe(0);
  });

  it('royal marriage without run scores 4', () => {
    const hand = makeCards(['KS', 'QS', 'AH', 'AH', 'AD', 'AC', '9S', '9H', '9D', '9C', 'JH', 'JD']);
    const m = scoreMeld(hand, TRUMP);
    expect(m.royalMarriage).toBe(4);
    expect(m.run).toBe(0);
  });

  it('common marriage in each non-trump suit scores 2 each', () => {
    // K+Q of H, D, C (three marriages = 6)
    const hand = makeCards(['KH', 'QH', 'KD', 'QD', 'KC', 'QC', '9S', '9S', 'JH', 'JD', 'AC', 'AH']);
    const m = scoreMeld(hand, TRUMP);
    expect(m.marriages).toBe(6);
  });

  it('aces around scores 10', () => {
    const hand = makeCards(['AS', 'AH', 'AD', 'AC', '9S', '9S', 'KH', 'QH', 'JD', 'JD', '9H', '9D']);
    const m = scoreMeld(hand, TRUMP);
    expect(m.acesAround).toBe(10);
  });

  it('kings around scores 8', () => {
    const hand = makeCards(['KS', 'KH', 'KD', 'KC', '9S', '9S', 'QH', 'QD', 'JD', 'JD', '9H', '9D']);
    const m = scoreMeld(hand, TRUMP);
    expect(m.kingsAround).toBe(8);
  });

  it('queens around scores 6', () => {
    const hand = makeCards(['QS', 'QH', 'QD', 'QC', '9S', '9S', 'KH', 'KD', 'JD', 'JD', '9H', '9D']);
    const m = scoreMeld(hand, TRUMP);
    expect(m.queensAround).toBe(6);
  });

  it('jacks around scores 4', () => {
    const hand = makeCards(['JS', 'JH', 'JD', 'JC', '9S', '9S', 'KH', 'QH', 'KD', 'QD', '9H', '9D']);
    const m = scoreMeld(hand, TRUMP);
    expect(m.jacksAround).toBe(4);
  });

  it('single pinochle scores 4', () => {
    const hand = makeCards(['QS', 'JD', '9S', '9S', 'KH', 'QH', 'KD', 'QD', '9H', '9D', 'AC', '9C']);
    const m = scoreMeld(hand, TRUMP);
    expect(m.pinochle).toBe(4);
  });

  it('double pinochle scores 40', () => {
    const hand = makeCards(['QS', 'QS', 'JD', 'JD', '9S', '9S', 'KH', 'QH', '9H', '9D', '9C', 'AC']);
    const m = scoreMeld(hand, TRUMP);
    expect(m.pinochle).toBe(40);
  });

  it('no meld at all scores 0', () => {
    const hand = makeCards(['9H', '9H', '9D', '9D', '9C', '9C', 'JH', 'JH', 'JC', 'JC', 'QH', 'QD']);
    const m = scoreMeld(hand, TRUMP);
    expect(m.run).toBe(0);
    expect(m.royalMarriage).toBe(0);
    expect(m.pinochle).toBe(0);
    expect(m.acesAround).toBe(0);
    expect(m.total).toBe(m.marriages + m.pinochle);
  });

  it('card used in run also counts toward kings around', () => {
    // K of trump contributes to run AND kings around
    const hand = makeCards(['AS', '10S', 'KS', 'QS', 'JS', 'KH', 'KD', 'KC', '9H', '9D', 'AH', 'AD']);
    const m = scoreMeld(hand, TRUMP);
    expect(m.run).toBe(15);
    expect(m.kingsAround).toBe(8);
    expect(m.royalMarriage).toBe(0); // suppressed by run
  });

  it('total is sum of all components', () => {
    const hand = makeCards(['AS', '10S', 'KS', 'QS', 'JS', 'AH', 'AD', 'AC', 'KH', 'KD', 'KC', '9S']);
    const m = scoreMeld(hand, TRUMP);
    const expected = m.run + m.royalMarriage + m.marriages +
      m.acesAround + m.kingsAround + m.queensAround + m.jacksAround +
      m.pinochle + m.nineOfTrump;
    expect(m.total).toBe(expected);
  });
});
