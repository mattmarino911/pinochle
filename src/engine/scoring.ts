import {
  Card, HandResult, MeldBySeat, Seat, TeamId,
  TrickRecord, seatTeam,
} from './types.js';

// ─── Counter values ───────────────────────────────────────────────────────────

// Point cards: A, 10, K = 1 point each. Q, J, 9 = 0.
const COUNTER_VALUE: Partial<Record<string, number>> = {
  'A': 1, '10': 1, 'K': 1,
};

export function cardCounterValue(card: Card): number {
  return COUNTER_VALUE[card.rank] ?? 0;
}

// Total counters in a set of tricks. A/10/K each worth 1 point (24 total),
// plus 1 bonus point awarded to the team that wins the last trick = 25 max.
export function tallyCounters(
  tricks: TrickRecord[],
): { countersByTeam: [number, number]; lastTrickWinnerTeam: TeamId } {
  const counters: [number, number] = [0, 0];

  for (const trick of tricks) {
    const team = seatTeam(trick.winnerSeat);
    for (const p of trick.plays) {
      counters[team] += cardCounterValue(p.card);
    }
  }

  const lastTrick = tricks[tricks.length - 1]!;
  const lastTeam = seatTeam(lastTrick.winnerSeat);

  // +1 bonus for winning the last trick
  counters[lastTeam] += 1;

  return { countersByTeam: counters, lastTrickWinnerTeam: lastTeam };
}

// ─── Hand scoring ─────────────────────────────────────────────────────────────

export interface HandScoreInput {
  bidWinnerSeat: Seat;
  bidAmount: number;
  meldBySeat: MeldBySeat;
  tricks: TrickRecord[];
}

export function scoreHand(input: HandScoreInput): {
  countersByTeam: [number, number];
  lastTrickWinnerTeam: TeamId;
  teamTookTrick: [boolean, boolean];
  meldByTeam: [number, number];
  handScoreByTeam: [number, number];
  bidTeamMade: boolean;
} {
  const { bidWinnerSeat, bidAmount, meldBySeat, tricks } = input;
  const bidTeam = seatTeam(bidWinnerSeat);
  const defTeam: TeamId = bidTeam === 0 ? 1 : 0;

  const { countersByTeam, lastTrickWinnerTeam } = tallyCounters(tricks);

  const teamTookTrick: [boolean, boolean] = [false, false];
  for (const trick of tricks) {
    teamTookTrick[seatTeam(trick.winnerSeat)] = true;
  }

  // Raw meld by team (sum of all seats on each team)
  const rawMeld: [number, number] = [0, 0];
  for (let s = 0; s < 4; s++) {
    const seat = s as Seat;
    rawMeld[seatTeam(seat)] += meldBySeat[seat].total;
  }

  // Must-take-a-trick rule: team with 0 tricks loses their meld
  const meldByTeam: [number, number] = [
    teamTookTrick[0] ? rawMeld[0] : 0,
    teamTookTrick[1] ? rawMeld[1] : 0,
  ];

  const bidTeamTotal = meldByTeam[bidTeam] + countersByTeam[bidTeam];
  const defTeamTotal = meldByTeam[defTeam] + countersByTeam[defTeam];

  const bidTeamMade = bidTeamTotal >= bidAmount;

  const handScoreByTeam: [number, number] = [0, 0];
  handScoreByTeam[bidTeam] = bidTeamMade ? bidTeamTotal : -bidAmount;
  handScoreByTeam[defTeam] = defTeamTotal;

  return {
    countersByTeam,
    lastTrickWinnerTeam,
    teamTookTrick,
    meldByTeam,
    handScoreByTeam,
    bidTeamMade,
  };
}

// ─── Game end detection ───────────────────────────────────────────────────────

export const WINNING_SCORE = 150;
export const AUTO_LOSE_SCORE = -150; // reaching this or lower is an instant loss

// Determine if the game is over after applying handScores to current totals.
// Returns the winning team or null if the game continues.
//
// Rules (game to 150):
// - A team that reaches -150 or below auto-loses immediately (other team wins).
// - If only one team crosses 150, that team wins.
// - If both teams cross 150 in the same hand: bidding team wins if they made
//   their bid; defenders win if the bidding team was set.
// - If the bidding team is set and their total falls below 150 while defenders
//   are already at or above 150, defenders win.
export function detectWinner(
  oldScores: [number, number],
  handScoreByTeam: [number, number],
  bidTeam: TeamId,
  bidTeamMade: boolean,
): TeamId | null {
  const newScores: [number, number] = [
    oldScores[0] + handScoreByTeam[0],
    oldScores[1] + handScoreByTeam[1],
  ];

  // Auto-lose: reaching -150 or below is an instant loss
  const team0AutoLose = newScores[0] <= AUTO_LOSE_SCORE;
  const team1AutoLose = newScores[1] <= AUTO_LOSE_SCORE;
  if (team0AutoLose && !team1AutoLose) return 1;
  if (team1AutoLose && !team0AutoLose) return 0;
  // Both somehow auto-lose in the same hand — bidding team loses (extremely rare)
  if (team0AutoLose && team1AutoLose) return bidTeam === 0 ? 1 : 0;

  const team0Wins = newScores[0] >= WINNING_SCORE;
  const team1Wins = newScores[1] >= WINNING_SCORE;

  if (!team0Wins && !team1Wins) return null;

  if (team0Wins && team1Wins) {
    // Both cross 150 in the same hand — bidding team wins only if they made it
    return bidTeamMade ? bidTeam : (bidTeam === 0 ? 1 : 0);
  }

  if (team0Wins) return 0;
  return 1;
}
