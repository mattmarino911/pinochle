import { describe, it, expect } from 'vitest';
import { scoreHand, detectWinner, tallyCounters } from '../src/engine/scoring.js';
import { MeldBySeat, PlayedCard, Seat, TrickRecord } from '../src/engine/types.js';
import { scoreMeld } from '../src/engine/meld.js';
import { initBidState, passBid } from '../src/engine/bid.js';
import { Card, Suit } from '../src/engine/types.js';

let nextId = 0;
function card(rank: Card['rank'], suit: Suit): Card {
  return { rank, suit, id: nextId++ };
}

function makeTrick(
  trickNumber: number,
  leadSeat: Seat,
  winnerSeat: Seat,
  cards: [Card, Card, Card, Card],
): TrickRecord {
  const seats: Seat[] = [0, 1, 2, 3];
  const plays: PlayedCard[] = seats.map((s, i) => ({
    seat: s,
    card: cards[i]!,
  }));
  return { trickNumber, leadSeat, plays, winnerSeat };
}

function emptyMeld(): ReturnType<typeof scoreMeld> {
  return {
    run: 0, royalMarriage: 0, marriages: 0,
    acesAround: 0, kingsAround: 0, queensAround: 0, jacksAround: 0,
    pinochle: 0, total: 0,
  };
}

function meldWithTotal(total: number): ReturnType<typeof scoreMeld> {
  return { ...emptyMeld(), total };
}

function meldBySeat(s0: number, s1: number, s2: number, s3: number): MeldBySeat {
  return [meldWithTotal(s0), meldWithTotal(s1), meldWithTotal(s2), meldWithTotal(s3)];
}

// ─── Counter tallying ─────────────────────────────────────────────────────────

describe('tallyCounters', () => {
  it('A/10/K worth 1 each, Q/J/9 worth 0, all go to trick winner', () => {
    // Seat 0 wins the only trick — cards: A♥(1) + 10♠(1) + K♦(1) + Q♣(0) = 3
    // Plus the +1 last-trick bonus → team 0 gets 4 total.
    const trick = makeTrick(1, 0, 0, [
      card('A', 'H'), card('10', 'S'), card('K', 'D'), card('Q', 'C'),
    ]);
    const { countersByTeam } = tallyCounters([trick]);
    expect(countersByTeam[0]).toBe(4); // 3 card points + 1 last-trick bonus
    expect(countersByTeam[1]).toBe(0);
  });

  it('J and 9 are worth 0 (last-trick bonus still applies)', () => {
    // Seat 0 wins the only trick — all zero-value cards, but still gets +1 last-trick.
    const trick = makeTrick(1, 0, 0, [
      card('J', 'H'), card('9', 'S'), card('J', 'D'), card('9', 'C'),
    ]);
    const { countersByTeam } = tallyCounters([trick]);
    expect(countersByTeam[0]).toBe(1); // 0 card points + 1 last-trick bonus
    expect(countersByTeam[1]).toBe(0);
  });

  it('total counters across all tricks sum to 25 (24 card points + 1 last-trick bonus)', () => {
    // 12 tricks where team 0 wins all; each trick has A+10 (2 pts) and two 9s (0 pts)
    const tricks: TrickRecord[] = [];
    for (let i = 0; i < 12; i++) {
      tricks.push(makeTrick(i + 1, 0, 0, [
        card('A', 'H'), card('9', 'C'), card('10', 'D'), card('9', 'S'),
      ]));
    }
    const { countersByTeam } = tallyCounters(tricks);
    expect(countersByTeam[0] + countersByTeam[1]).toBe(25);
  });
});

// ─── Hand scoring ─────────────────────────────────────────────────────────────

describe('scoreHand', () => {
  it('bid team scores meld + counters when they make the bid', () => {
    // Bid team is seats 0&2 (team 0). Bid 25. Meld 20.
    // Tricks 1-2 each give team 0: A(1)+10(1)+K(1)+9(0) = 3 pts → 6 counters total.
    // 20 meld + 6 counters = 26 ≥ 25. Makes.
    const richTrick = (n: number) =>
      makeTrick(n, 0, 0, [card('A', 'H'), card('10', 'C'), card('K', 'D'), card('9', 'S')]);
    const tricks: TrickRecord[] = [
      richTrick(1), richTrick(2),
      ...Array.from({ length: 10 }, (_, i) =>
        makeTrick(i + 3, 0, 2, [card('9', 'H'), card('9', 'C'), card('9', 'D'), card('9', 'S')])),
    ];
    const result = scoreHand({
      bidWinnerSeat: 0,
      bidAmount: 25,
      meldBySeat: meldBySeat(20, 0, 0, 0),
      tricks,
    });
    expect(result.bidTeamMade).toBe(true);
    expect(result.handScoreByTeam[0]).toBeGreaterThanOrEqual(25);
  });

  it('bid team scores -bid when they go set', () => {
    // Bid 30. Team 0 gets 0 counters (all tricks to team 1), meld 20 → total 20 < 30 → set.
    const tricks: TrickRecord[] = Array.from({ length: 12 }, (_, i) =>
      makeTrick(i + 1, 1, 1, [card('A', 'H'), card('9', 'C'), card('K', 'D'), card('Q', 'S')]));
    const result = scoreHand({
      bidWinnerSeat: 0,
      bidAmount: 30,
      meldBySeat: meldBySeat(20, 0, 0, 0),
      tricks,
    });
    expect(result.bidTeamMade).toBe(false);
    expect(result.handScoreByTeam[0]).toBe(-30);
  });

  it('must-take-a-trick: team meld is 0 if they took no tricks', () => {
    // Team 0 (bidder) wins all tricks. Team 1 took none → their meld zeroed.
    const tricks: TrickRecord[] = Array.from({ length: 12 }, (_, i) =>
      makeTrick(i + 1, 0, 0, [card('A', 'H'), card('9', 'C'), card('9', 'D'), card('9', 'S')]));
    const result = scoreHand({
      bidWinnerSeat: 0,
      bidAmount: 25,
      meldBySeat: meldBySeat(0, 50, 0, 40), // team 1 has meld (seats 1+3)
      tricks,
    });
    expect(result.teamTookTrick[1]).toBe(false);
    expect(result.meldByTeam[1]).toBe(0); // zeroed out
  });

  it('defenders always score meld + counters when they took at least 1 trick', () => {
    // Team 0 bids and makes. Team 1 takes 1 trick and has meld.
    const tricks: TrickRecord[] = [
      makeTrick(1, 1, 1, [card('9', 'H'), card('A', 'H'), card('9', 'D'), card('9', 'S')]),
      ...Array.from({ length: 11 }, (_, i) =>
        makeTrick(i + 2, 0, 0, [card('A', 'H'), card('9', 'C'), card('9', 'D'), card('9', 'S')])),
    ];
    const result = scoreHand({
      bidWinnerSeat: 0,
      bidAmount: 25,
      meldBySeat: meldBySeat(0, 40, 0, 20),
      tricks,
    });
    expect(result.teamTookTrick[1]).toBe(true);
    expect(result.meldByTeam[1]).toBe(60); // 40 + 20
    expect(result.handScoreByTeam[1]).toBeGreaterThan(0);
  });
});

// ─── Game end detection ───────────────────────────────────────────────────────

describe('detectWinner', () => {
  it('returns null when neither team is at 150', () => {
    expect(detectWinner([80, 60], [20, 15], 0, true)).toBeNull();
  });

  it('team 0 wins when only they cross 150', () => {
    expect(detectWinner([130, 80], [30, 20], 0, true)).toBe(0);
  });

  it('team 1 wins when only they cross 150', () => {
    expect(detectWinner([80, 130], [10, 30], 1, true)).toBe(1);
  });

  it('bidding team wins tie-break if they made the bid', () => {
    // Both cross 150 in the same hand; bidding team is team 0 and made it
    expect(detectWinner([130, 130], [30, 30], 0, true)).toBe(0);
  });

  it('defenders win tie-break if bidding team was set', () => {
    // Both cross 150 but bidding team (0) went set
    expect(detectWinner([130, 130], [30, 30], 0, false)).toBe(1);
  });

  it('set team cannot win even if their running total would exceed 150', () => {
    // Bid team at 140, bid 25, goes set → new total 115. Defenders at 140 + 20 = 160.
    const winner = detectWinner([140, 140], [-25, 20], 0, false);
    expect(winner).toBe(1);
  });

  it('team auto-loses when score reaches -150', () => {
    // Bid team at -120, goes set by 30 → hits -150 auto-lose
    expect(detectWinner([-120, 80], [-30, 20], 0, false)).toBe(1);
  });

  it('auto-lose threshold is -150 exactly', () => {
    // -149 + 0 = -149: no trigger yet (neither team crosses win or auto-lose threshold)
    expect(detectWinner([0, 80], [-149, 20], 0, false)).toBeNull();
    // -149 + -1 = -150: exactly hits -150 → auto-lose triggers
    expect(detectWinner([-149, 80], [-1, 20], 0, false)).toBe(1);
  });
});

