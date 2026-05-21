import { describe, it, expect } from 'vitest';
import { createGame, actionBid, actionPass, actionNameTrump, actionPartnerSend, actionWinnerReturn, actionStartTricks, actionPlayCard, actionNextHand } from '../src/engine/game.js';
import { PinochleError, PlayerInfo, Seat } from '../src/engine/types.js';

function makePlayers(): [PlayerInfo, PlayerInfo, PlayerInfo, PlayerInfo] {
  return [
    { seat: 0, name: 'Alice', isBot: false },
    { seat: 1, name: 'Bob', isBot: false },
    { seat: 2, name: 'Carol', isBot: false },
    { seat: 3, name: 'Dave', isBot: false },
  ];
}

// Clockwise on screen: top → right → bottom → left (+3 per step in seat numbers).
// With dealer=0: under=3 (CW from dealer), first bidder=2 (across from dealer)
//   bid order (CW): 2 → 1 → 0 → 3(under)

describe('game phase guard', () => {
  it('rejects out-of-phase actions', () => {
    const g = createGame('ABC123', makePlayers(), 0, 42);
    expect(() => actionNameTrump(g, 0, 'S')).toThrow(PinochleError);
  });

  it('rejects out-of-turn bids', () => {
    const g = createGame('ABC123', makePlayers(), 0, 42);
    // Dealer is seat 0, first bidder is seat 2
    expect(() => actionBid(g, 0, 25)).toThrow(PinochleError);
  });

  it('rejects bid below minimum', () => {
    const g = createGame('ABC123', makePlayers(), 0, 42);
    // seat 2 bids first but amount too low
    expect(() => actionBid(g, 2, 20)).toThrow(PinochleError);
  });

  it('rejects under-bid', () => {
    let g = createGame('ABC123', makePlayers(), 0, 42);
    g = actionBid(g, 2, 26);
    // seat 1 is next (CW from 2); must bid higher than 26
    expect(() => actionBid(g, 1, 25)).toThrow(PinochleError);
  });

  it('rejects re-bid after passing', () => {
    let g = createGame('ABC123', makePlayers(), 0, 42);
    g = actionPass(g, 2); // seat 2 passes first
    // Seat 2 tries to bid on seat 1's turn (wrong seat, and already passed)
    expect(() => actionBid(g, 2, 25)).toThrow(PinochleError);
  });
});

describe('bidding flow', () => {
  it('transitions to naming_trump after bid is won', () => {
    let g = createGame('ABC123', makePlayers(), 0, 42);
    // Dealer=0, bid order: 2 → 1 → 0 → 3(under)
    g = actionPass(g, 2);
    g = actionPass(g, 1);
    g = actionPass(g, 0);
    // All 3 passed — under player (seat 3) is forced to bid
    expect(g.phase).toBe('bidding');
    expect(g.currentHand!.bidState.currentTurn).toBe(3);
    g = actionBid(g, 3, 25);
    expect(g.phase).toBe('naming_trump');
    expect(g.currentHand!.bidState.highBidderSeat).toBe(3);
    expect(g.currentHand!.bidState.currentBid).toBe(25);
  });

  it('highest bidder wins when multiple players bid', () => {
    let g = createGame('ABC123', makePlayers(), 0, 42);
    // Dealer=0, bid order: 2 → 1 → 0 → 3(under)
    g = actionBid(g, 2, 27);
    g = actionBid(g, 1, 30);
    g = actionPass(g, 0);
    g = actionPass(g, 3);  // under passes (someone bid higher)
    g = actionPass(g, 2);  // seat 2 passes on second turn
    expect(g.phase).toBe('naming_trump');
    expect(g.currentHand!.bidState.highBidderSeat).toBe(1);
    expect(g.currentHand!.bidState.currentBid).toBe(30);
  });
});

describe('pass phase', () => {
  function advanceToBidWon(seed = 42) {
    let g = createGame('ABC123', makePlayers(), 0, seed);
    // Force under player (seat 3) to win bid: pass 2, 1, 0
    g = actionPass(g, 2);
    g = actionPass(g, 1);
    g = actionPass(g, 0);
    expect(g.phase).toBe('bidding');
    expect(g.currentHand!.bidState.currentTurn).toBe(3);
    g = actionBid(g, 3, 25);
    expect(g.phase).toBe('naming_trump');
    return g;
  }

  it('transitions through trump → partner_passing → winner_returning → meld', () => {
    let g = advanceToBidWon();
    const winnerSeat = g.currentHand!.bidState.highBidderSeat as Seat; // seat 3
    g = actionNameTrump(g, winnerSeat, 'S');
    expect(g.phase).toBe('partner_passing');

    // Partner of seat 3 is seat 1
    const partnerHand = g.currentHand!.hands[1];
    const sendIds = partnerHand.slice(0, 4).map(c => c.id);
    g = actionPartnerSend(g, 1, sendIds);
    expect(g.phase).toBe('winner_returning');

    const winnerHand = g.currentHand!.hands[3]; // now has 16 cards
    expect(winnerHand).toHaveLength(16);
    const returnIds = winnerHand.slice(0, 4).map(c => c.id);
    g = actionWinnerReturn(g, 3, returnIds);
    // May go to 'meld' or 'game_complete' (if all-8-nines triggered)
    expect(['meld', 'game_complete']).toContain(g.phase);

    if (g.phase === 'meld') {
      // Both hands back to 12
      expect(g.currentHand!.hands[3]).toHaveLength(12);
      expect(g.currentHand!.hands[1]).toHaveLength(12);
    }
  });

  it('rejects sending wrong number of cards', () => {
    let g = advanceToBidWon();
    g = actionNameTrump(g, 3, 'S');
    const partnerHand = g.currentHand!.hands[1]; // partner of seat 3
    expect(() => actionPartnerSend(g, 1, [partnerHand[0]!.id])).toThrow(PinochleError);
  });
});

describe('deck and deal', () => {
  it('deals exactly 12 cards to each of 4 players', () => {
    const g = createGame('ABC123', makePlayers(), 0, 1);
    const hand = g.currentHand!;
    for (let s = 0; s < 4; s++) {
      expect(hand.hands[s as Seat]).toHaveLength(12);
    }
  });

  it('all 48 cards are dealt (no duplicates, none missing)', () => {
    const g = createGame('ABC123', makePlayers(), 0, 1);
    const hand = g.currentHand!;
    const ids = hand.hands.flat().map(c => c.id);
    expect(ids.length).toBe(48);
    expect(new Set(ids).size).toBe(48);
  });

  it('dealer starts at the configured seat', () => {
    const g = createGame('ABC123', makePlayers(), 0, 42);
    expect(g.dealerSeat).toBe(0);
    // Bidding starts at dealer+2 (seat across from dealer)
    expect(g.currentHand!.bidState.currentTurn).toBe(2);
  });

  it('bid order wraps correctly when dealer is seat 3', () => {
    // Dealer=3: under=(3+3)%4=2, first bidder=(3+2)%4=1
    const g3 = createGame('ABC123', makePlayers(), 3, 42);
    expect(g3.currentHand!.bidState.currentTurn).toBe(1);
  });
});
