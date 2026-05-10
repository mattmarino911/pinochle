import { BidState, PinochleError, Seat, leftOf } from './types.js';

export const MIN_BID = 25;

// Build the initial bid state for a hand.
// The player immediately left of the dealer is "under" — they are forced to bid
// MIN_BID if everyone else passes, and they always bid last.
// Bidding starts with the second player counterclockwise from the dealer.
export function initBidState(dealerSeat: Seat): BidState {
  const firstBidder = leftOf(leftOf(dealerSeat)); // dealer+2 (mod 4)
  return {
    currentBid: 0,
    highBidderSeat: null,
    passed: [false, false, false, false],
    currentTurn: firstBidder,
    complete: false,
  };
}

// The "under" seat: left of dealer, forced to bid if all others pass.
export function underSeat(dealerSeat: Seat): Seat {
  return leftOf(dealerSeat);
}

// Place a bid. amount must be > currentBid and >= MIN_BID.
export function placeBid(state: BidState, seat: Seat, amount: number): BidState {
  validateTurn(state, seat);
  if (amount < MIN_BID) throw new PinochleError(`Bid must be at least ${MIN_BID}`);
  if (amount <= state.currentBid) {
    throw new PinochleError(`Bid must be higher than current bid of ${state.currentBid}`);
  }

  const next = advanceTurn({ ...state, currentBid: amount, highBidderSeat: seat });
  return next;
}

// Pass the bid for a seat. Once passed, a player cannot re-enter.
export function passBid(state: BidState, seat: Seat): BidState {
  validateTurn(state, seat);

  const passed: [boolean, boolean, boolean, boolean] = [...state.passed] as [boolean, boolean, boolean, boolean];
  passed[seat] = true;

  return advanceTurn({ ...state, passed });
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

function validateTurn(state: BidState, seat: Seat): void {
  if (state.complete) throw new PinochleError('Bidding is already complete');
  if (seat !== state.currentTurn) {
    throw new PinochleError(`It is seat ${state.currentTurn}'s turn to bid, not seat ${seat}`);
  }
  if (state.passed[seat]) throw new PinochleError(`Seat ${seat} has already passed`);
}

// After a bid or pass, advance currentTurn to the next non-passed seat and check
// for completion. Handles the forced-dealer rule: if the first 3 players all pass,
// the dealer is forced to take the bid at MIN_BID.
function advanceTurn(state: BidState): BidState {
  const activePlayers = ([0, 1, 2, 3] as Seat[]).filter(s => !state.passed[s]);

  // Only 1 active player left (or 0) — bidding is over (or forced)
  if (activePlayers.length <= 1) {
    // If no one bid yet and all passed except dealer, dealer is forced to take MIN_BID.
    // We do NOT auto-complete — just route currentTurn to them and wait for an explicit bid.
    // This ensures the human (or bot) actually goes through the bid action.
    if (state.highBidderSeat === null && activePlayers.length === 1) {
      const forcedSeat = activePlayers[0]!;
      return { ...state, currentTurn: forcedSeat };
    }
    // Normal completion: one player still active (already bid), or somehow 0 active
    return { ...state, complete: true };
  }

  // Advance to next non-passed seat clockwise
  let next = leftOf(state.currentTurn);
  while (state.passed[next]) {
    next = leftOf(next);
  }

  return { ...state, currentTurn: next };
}
