import { describe, it, expect } from 'vitest';
import { initBidState, passBid, placeBid, underSeat } from '../src/engine/bid.js';
import { PinochleError } from '../src/engine/types.js';

// Bid order with dealer D:
//   (D+2)%4 → (D+3)%4 → D → (D+1)%4 [under, forced if others all pass]

describe('forced under bid', () => {
  it('under player (left of dealer) is forced to bid when first 3 players all pass', () => {
    // Dealer is seat 3; bid order: 1 → 2 → 3 → 0(under)
    let state = initBidState(3);
    expect(state.currentTurn).toBe(1);
    state = passBid(state, 1);
    state = passBid(state, 2);
    state = passBid(state, 3);
    // After 3 passes, bidding is NOT yet complete — under player (seat 0) is forced
    expect(state.complete).toBe(false);
    expect(state.currentTurn).toBe(0);
    expect(state.currentBid).toBe(0);
    // Under player must bid at least MIN_BID (25)
    state = placeBid(state, 0, 25);
    expect(state.complete).toBe(true);
    expect(state.currentBid).toBe(25);
    expect(state.highBidderSeat).toBe(0);
  });

  it('underSeat helper returns left of dealer', () => {
    expect(underSeat(0)).toBe(1);
    expect(underSeat(1)).toBe(2);
    expect(underSeat(2)).toBe(3);
    expect(underSeat(3)).toBe(0);
  });

  it('once a player passes they cannot re-enter', () => {
    // Dealer 0; bid order: 2 → 3 → 0 → 1(under)
    let state = initBidState(0);
    expect(state.currentTurn).toBe(2);
    state = passBid(state, 2);
    state = placeBid(state, 3, 25);
    // Seats 0 and 1 still active; seat 2 is out
    state = passBid(state, 0);
    // Now seat 1 (under, seat 2 skipped)
    expect(state.currentTurn).toBe(1);
    expect(state.passed[2]).toBe(true);
  });

  it('highest bidder wins when others pass', () => {
    // Dealer 0; bid order: 2 → 3 → 0 → 1(under)
    let state = initBidState(0);
    state = placeBid(state, 2, 27);
    state = placeBid(state, 3, 30);
    state = passBid(state, 0);
    state = passBid(state, 1);
    state = passBid(state, 2);
    expect(state.complete).toBe(true);
    expect(state.highBidderSeat).toBe(3);
    expect(state.currentBid).toBe(30);
  });

  it('rejects bid lower than current high', () => {
    // Dealer 0; first turn is seat 2
    let state = initBidState(0);
    state = placeBid(state, 2, 27);
    expect(() => placeBid(state, 3, 26)).toThrow(PinochleError);
  });

  it('rejects out-of-turn bid', () => {
    // Dealer 0; first turn is seat 2
    const state = initBidState(0);
    expect(() => placeBid(state, 0, 25)).toThrow(PinochleError);
  });
});
