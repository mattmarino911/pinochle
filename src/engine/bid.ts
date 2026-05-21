import { BidState, PinochleError, Seat } from './types.js';

export const MIN_BID = 25;

// Build the initial bid state for a hand.
// The player immediately left of the dealer is "under" — they are forced to bid
// MIN_BID if everyone else passes, and they always bid last.
// Bidding starts with the second player counterclockwise from the dealer.
export function initBidState(dealerSeat: Seat): BidState {
  const firstBidder = ((dealerSeat + 2) % 4) as Seat; // seat directly across from dealer
  return {
    currentBid: 0,
    highBidderSeat: null,
    passed: [false, false, false, false],
    currentTurn: firstBidder,
    complete: false,
    bidsBySeat: [null, null, null, null],
  };
}

// The "under" seat: one seat CLOCKWISE from the dealer (top→right→bottom→left on screen).
// Forced to bid at least MIN_BID if all others pass; bidding always ends with them.
export function underSeat(dealerSeat: Seat): Seat {
  return ((dealerSeat + 3) % 4) as Seat;
}

// Place a bid. amount must be > currentBid and >= MIN_BID.
export function placeBid(state: BidState, seat: Seat, amount: number): BidState {
  validateTurn(state, seat);
  if (amount < MIN_BID) throw new PinochleError(`Bid must be at least ${MIN_BID}`);
  if (amount <= state.currentBid) {
    throw new PinochleError(`Bid must be higher than current bid of ${state.currentBid}`);
  }

  const bidsBySeat = [...state.bidsBySeat] as BidState['bidsBySeat'];
  bidsBySeat[seat] = amount;
  return advanceTurn({ ...state, currentBid: amount, highBidderSeat: seat, bidsBySeat });
}

// Pass the bid for a seat. Once passed, a player cannot re-enter.
export function passBid(state: BidState, seat: Seat): BidState {
  validateTurn(state, seat);

  const passed = [...state.passed] as BidState['passed'];
  passed[seat] = true;

  const bidsBySeat = [...state.bidsBySeat] as BidState['bidsBySeat'];
  bidsBySeat[seat] = 'pass';

  return advanceTurn({ ...state, passed, bidsBySeat });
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

  // Advance clockwise (top→right→bottom→left on screen) so the under seat is always last to act
  let next = ((state.currentTurn + 3) % 4) as Seat;
  while (state.passed[next]) {
    next = ((next + 3) % 4) as Seat;
  }

  return { ...state, currentTurn: next };
}
