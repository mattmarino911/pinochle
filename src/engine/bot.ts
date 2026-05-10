/**
 * Medium-difficulty bot AI.
 *
 * Visibility contract: the bot only ever receives its own hand plus the public
 * game state (scores, bids placed, tricks played, meld revealed). It never sees
 * opponents' hands or unrevealed partner cards.
 */

import {
  BidState, Card, Hand, PlayedCard, RANK_VALUE,
  Seat, Suit, SUITS, TrickRecord, TrickState, partnerOf, seatTeam,
} from './types.js';
import { scoreMeld } from './meld.js';
import { getLegalCards, resolveTrickWinner } from './trick.js';

// ─── Bidding ──────────────────────────────────────────────────────────────────

export interface BidDecision {
  action: 'bid' | 'pass';
  amount?: number; // set when action === 'bid'
  preferredTrump: Suit; // best trump regardless of bid decision
}

// Evaluate the hand and decide whether/how much to bid.
export function botBidDecision(hand: Hand, bidState: BidState): BidDecision {
  const preferredTrump = pickBestTrump(hand);
  const projection = projectHandValue(hand, preferredTrump);
  // Small safety buffer — bots are willing to bid if the hand projects to be worth it
  const maxBid = projection - 2;
  const minNeeded = Math.max(bidState.currentBid + 1, 25);

  if (maxBid >= minNeeded) {
    return { action: 'bid', amount: minNeeded, preferredTrump };
  }
  return { action: 'pass', preferredTrump };
}

// ─── Trump selection ──────────────────────────────────────────────────────────

// Pick the trump suit that maximizes (meld + trump strength).
export function pickBestTrump(hand: Hand): Suit {
  let best: Suit = 'S';
  let bestScore = -1;
  for (const suit of SUITS) {
    const meld = scoreMeld(hand, suit).total;
    const strength = trumpStrength(hand, suit);
    const score = meld + strength;
    if (score > bestScore) {
      bestScore = score;
      best = suit;
    }
  }
  return best;
}

// Quantify how strong a suit would be as trump.
function trumpStrength(hand: Hand, suit: Suit): number {
  const trumpCards = hand.filter(c => c.suit === suit);
  const len = trumpCards.length;
  // Long trump = ruffing power; each trump above 3 adds value
  const lengthBonus = Math.max(0, len - 3) * 8;
  // Aces and 10s of trump are powerful
  const highCardBonus = trumpCards.reduce((sum, c) => {
    if (c.rank === 'A') return sum + 15;
    if (c.rank === '10') return sum + 8;
    if (c.rank === 'K') return sum + 4;
    return sum;
  }, 0);
  return lengthBonus + highCardBonus;
}

// ─── Hand value projection ────────────────────────────────────────────────────

// Estimate the total hand value (meld + play) this player + partner will achieve.
// Play points: A/10/K = 1 pt each (24 total) + 1 for last trick = 25 max per hand.
function projectHandValue(hand: Hand, trump: Suit): number {
  const meld = scoreMeld(hand, trump).total;

  // Play (counter) estimate — a team typically captures about 10-13 of the 25 available.
  // We start from a conservative base and add bonuses for strong cards.
  let playEstimate = 10;

  const aces = hand.filter(c => c.rank === 'A');
  playEstimate += aces.length * 2; // each ace virtually guarantees a trick + counter haul

  const trumpCards = hand.filter(c => c.suit === trump);
  if (trumpCards.length >= 5) playEstimate += 3; // long trump = ruffing power
  else if (trumpCards.length >= 3) playEstimate += 1;

  // Trump high cards (A, 10) are near-certain to score
  const trumpHighCards = trumpCards.filter(c => c.rank === 'A' || c.rank === '10').length;
  playEstimate += trumpHighCards * 1.5;

  // Partner meld estimate — average partner contributes 8-12 meld points
  const partnerMeld = 10;

  return meld + playEstimate + partnerMeld;
}

// ─── Pass selection ───────────────────────────────────────────────────────────

// Partner sending 4 cards to the bid winner.
// Priority (descending): trump A → trump 10 → trump K → trump Q → trump J →
//   off-suit aces → trump 9 → pinochle pieces (J♦ / Q♠) → everything else.
export function botSelectPartnerPass(hand: Hand, trump: Suit): number[] {
  function sendPriority(card: Card): number {
    if (card.suit === trump) {
      if (card.rank === 'A')  return 80;
      if (card.rank === '10') return 70;
      if (card.rank === 'K')  return 60;
      if (card.rank === 'Q')  return 50;
      if (card.rank === 'J')  return 40;
      if (card.rank === '9')  return 20;
    }
    if (card.rank === 'A') return 30; // off-suit ace
    // Pinochle pieces (J of Diamonds or Q of Spades) are meld helpers
    if (card.suit === 'D' && card.rank === 'J') return 10;
    if (card.suit === 'S' && card.rank === 'Q') return 10;
    return 0;
  }

  // Sort descending by send priority — most helpful cards first
  const sorted = [...hand].sort((a, b) => sendPriority(b) - sendPriority(a));
  return sorted.slice(0, 4).map(c => c.id);
}

// Bid winner returning 4 cards after receiving partner's 4 (called with 16-card hand).
// Goal: return the 4 least-valuable cards after consolidating the hand.
export function botSelectWinnerReturn(hand: Hand, trump: Suit): number[] {
  return selectCardsToSend(hand, trump, 'winner');
}

function selectCardsToSend(hand: Hand, trump: Suit, role: 'partner' | 'winner'): number[] {
  // Score each card by how much we want to keep it (higher = keep it)
  const scored = hand.map(card => ({
    card,
    keepScore: keepScore(card, hand, trump, role),
  }));

  // Sort ascending by keepScore — lowest = most disposable
  scored.sort((a, b) => a.keepScore - b.keepScore);

  return scored.slice(0, 4).map(s => s.card.id);
}

function keepScore(card: Card, hand: Hand, trump: Suit, role: 'partner' | 'winner'): number {
  let score = 0;

  // Aces are valuable in all contexts
  if (card.rank === 'A') score += 100;
  // 10s in trump are valuable
  if (card.rank === '10' && card.suit === trump) score += 80;
  // Trump cards in general
  if (card.suit === trump) score += 30;
  // Non-trump 10s: medium value
  if (card.rank === '10' && card.suit !== trump) score += 20;
  // Kings and Queens contribute to meld
  if (card.rank === 'K') score += 15;
  if (card.rank === 'Q') score += 12;
  // Jacks: low value unless trump or meld
  if (card.rank === 'J' && card.suit === trump) score += 10;
  // 9s of trump: some value (dix)
  if (card.rank === '9' && card.suit === trump) score += 5;

  // Bonus: card contributes to around melds (aces/kings/queens/jacks around)
  const aroundRanks = ['A', 'K', 'Q', 'J'];
  if (aroundRanks.includes(card.rank)) {
    // Check if keeping this card contributes to an "around" (all 4 suits)
    const sameRankCount = hand.filter(c => c.rank === card.rank).length;
    if (sameRankCount >= 4) score += 40; // likely around meld
    else if (sameRankCount >= 3) score += 15; // one away from around
  }

  // Partner role: we can be a bit more generous sending trump to help winner's meld
  // (winner's role is to consolidate, so they keep more trump)
  if (role === 'partner' && card.suit === trump && card.rank !== 'A' && card.rank !== '10') {
    score -= 5; // slightly more willing to send low trump to support winner's meld
  }

  return score;
}

// ─── Trick play ───────────────────────────────────────────────────────────────

export interface TrickContext {
  seat: Seat;
  hand: Hand;
  trickState: TrickState;
  trump: Suit;
  completedTricks: TrickRecord[]; // for card-counting awareness
}

export function botPlayCard(ctx: TrickContext): number {
  const { seat, hand, trickState, trump } = ctx;
  const legal = getLegalCards(hand, trickState.plays, trump);

  if (legal.length === 1) return legal[0]!.id;

  if (trickState.plays.length === 0) {
    return chooseLead(legal, hand, trump, ctx.completedTricks).id;
  }

  return chooseFollow(legal, trickState.plays, seat, trump).id;
}

// ─── Lead selection ───────────────────────────────────────────────────────────

function chooseLead(legal: Card[], hand: Hand, trump: Suit, done: TrickRecord[]): Card {
  // Count remaining aces to gauge whether it's safe to lead high
  const playedIds = new Set(done.flatMap(t => t.plays.map(p => p.card.id)));

  // 1. Lead aces of non-trump side suits (likely to win)
  const sideAce = legal.find(c => c.suit !== trump && c.rank === 'A');
  if (sideAce) return sideAce;

  // 2. Lead trump ace if we have it
  const trumpAce = legal.find(c => c.suit === trump && c.rank === 'A');
  if (trumpAce) return trumpAce;

  // 3. If we have 5+ trump, lead high trump to pull opponents' trump
  const trumpCards = legal.filter(c => c.suit === trump);
  if (trumpCards.length >= 5) {
    return highestCard(trumpCards);
  }

  // 4. Lead king of a suit where we also hold the ace (setup for next trick)
  const kingSetup = legal.find(c => c.rank === 'K' &&
    hand.some(h => h.suit === c.suit && h.rank === 'A'));
  if (kingSetup) return kingSetup;

  // 5. Lead lowest card to avoid giving away counters
  return lowestCard(legal);
}

// ─── Follow selection ─────────────────────────────────────────────────────────

function chooseFollow(
  legal: Card[],
  plays: PlayedCard[],
  mySeat: Seat,
  trump: Suit,
): Card {
  const myTeam = seatTeam(mySeat);
  const currentWinnerSeat = resolveTrickWinner(plays, trump);
  const partnerWinning = seatTeam(currentWinnerSeat) === myTeam;

  const ledSuit = plays[0]!.card.suit;

  if (partnerWinning) {
    // Partner is winning — contribute counters if we can, otherwise dump lowest
    return contributeOrDump(legal, trump);
  }

  // Opponent is winning — try to win with the cheapest winning card
  // Find the minimum-ranked legal card that would beat the current leader
  const winningOptions = legal.filter(c => {
    // Simulate: would playing this card win the trick?
    const simPlays = [...plays, { seat: mySeat, card: c }];
    return resolveTrickWinner(simPlays, trump) === mySeat;
  });

  if (winningOptions.length > 0) {
    // Win with lowest-valued winning card to conserve high cards
    return lowestCard(winningOptions);
  }

  // Can't win — dump the lowest card
  return lowestCard(legal);
}

// If partner is winning: play highest counter card (we want those points in our pile);
// but don't waste trump — dump lowest non-trump first if no counter benefit.
function contributeOrDump(legal: Card[], trump: Suit): Card {
  // Play highest non-trump counter (ace or ten) to contribute points
  const nonTrumpCounters = legal.filter(
    c => c.suit !== trump && (c.rank === 'A' || c.rank === '10'),
  );
  if (nonTrumpCounters.length > 0) return highestCard(nonTrumpCounters);

  // Otherwise dump lowest non-trump card
  const nonTrump = legal.filter(c => c.suit !== trump);
  if (nonTrump.length > 0) return lowestCard(nonTrump);

  // Only trump left — dump lowest trump
  return lowestCard(legal);
}

// ─── Card utilities ───────────────────────────────────────────────────────────

function highestCard(cards: Card[]): Card {
  return cards.reduce((best, c) =>
    RANK_VALUE[c.rank] > RANK_VALUE[best.rank] ? c : best,
  );
}

function lowestCard(cards: Card[]): Card {
  return cards.reduce((best, c) =>
    RANK_VALUE[c.rank] < RANK_VALUE[best.rank] ? c : best,
  );
}
