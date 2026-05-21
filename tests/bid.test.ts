import { describe, it, expect } from 'vitest';
import { initBidState, passBid, placeBid, underSeat } from '../src/engine/bid.js';
import { PinochleError } from '../src/engine/types.js';

// Clockwise on screen: top → right → bottom → left (seat numbers: +3 per step).
// Under player = one seat CW from dealer = (dealer+3) % 4.
// Bid order starts at dealer+2 (opposite) and advances CW so under always acts last.
//
// Dealer 0 → under=3, first bidder=2, order: 2→1→0→3
// Dealer 3 → under=2, first bidder=1, order: 1→0→3→2

describe('forced under bid', () => {
  it('under player (CW from dealer) is forced to bid when first 3 players all pass', () => {
    // Dealer is seat 3; under=2, bid order: 1 → 0 → 3 → 2(under)
    let state = initBidState(3);
    expect(state.currentTurn).toBe(1);
    state = passBid(state, 1);
    state = passBid(state, 0);
    state = passBid(state, 3);
    // After 3 passes, bidding is NOT yet complete — under player (seat 2) is forced
    expect(state.complete).toBe(false);
    expect(state.currentTurn).toBe(2);
    expect(state.currentBid).toBe(0);
    // Under player must bid at least MIN_BID (25)
    state = placeBid(state, 2, 25);
    expect(state.complete).toBe(true);
    expect(state.currentBid).toBe(25);
    expect(state.highBidderSeat).toBe(2);
  });

  it('underSeat helper returns one seat CW from dealer', () => {
    expect(underSeat(0)).toBe(3);
    expect(underSeat(1)).toBe(0);
    expect(underSeat(2)).toBe(1);
    expect(underSeat(3)).toBe(2);
  });

  it('once a player passes they cannot re-enter', () => {
    // Dealer 0; bid order: 2 → 1 → 0 → 3(under)
    let state = initBidState(0);
    expect(state.currentTurn).toBe(2);
    state = passBid(state, 2);
    state = placeBid(state, 1, 25);
    // Seats 0 and 3 still active; seat 2 is out
    state = passBid(state, 0);
    // Now seat 3 (under)
    expect(state.currentTurn).toBe(3);
    expect(state.passed[2]).toBe(true);
  });

  it('highest bidder wins when others pass', () => {
    // Dealer 0; bid order: 2 → 1 → 0 → 3(under)
    let state = initBidState(0);
    state = placeBid(state, 2, 27);
    state = placeBid(state, 1, 30);
    state = passBid(state, 0);
    state = passBid(state, 3);  // under passes (someone already bid higher)
    state = passBid(state, 2);  // seat 2 passes on second turn
    expect(state.complete).toBe(true);
    expect(state.highBidderSeat).toBe(1);
    expect(state.currentBid).toBe(30);
  });

  it('rejects bid lower than current high', () => {
    // Dealer 0; first turn is seat 2
    let state = initBidState(0);
    state = placeBid(state, 2, 27);
    expect(() => placeBid(state, 1, 26)).toThrow(PinochleError);
  });

  it('rejects out-of-turn bid', () => {
    // Dealer 0; first turn is seat 2
    const state = initBidState(0);
    expect(() => placeBid(state, 0, 25)).toThrow(PinochleError);
  });
});
