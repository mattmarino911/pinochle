import {
  Card, GameState, Hand, HandResult, HandState, PinochleError,
  PlayerInfo, Seat, Suit, TeamId, seatTeam,
} from './types.js';
import { createDeck, dealHands, makePrng, shuffle } from './deck.js';
import { MIN_BID, initBidState, passBid, placeBid } from './bid.js';
import { initPassState, partnerSendCards, winnerReturnCards } from './pass.js';
import { scoreMeldBySeat, hasAllEightNines } from './meld.js';
import { initTrickState, isTrickPlayComplete, playCard, tricksByTeam } from './trick.js';
import { detectWinner, scoreHand } from './scoring.js';

// ─── Factory ──────────────────────────────────────────────────────────────────

export function createGame(
  roomCode: string,
  players: [PlayerInfo, PlayerInfo, PlayerInfo, PlayerInfo],
  dealerSeat: Seat = 0,
  seed?: number,
): GameState {
  return {
    phase: 'bidding',
    roomCode,
    players,
    scores: [0, 0],
    dealerSeat,
    handNumber: 1,
    currentHand: dealNewHand(1, dealerSeat, seed),
    handHistory: [],
    winnerTeam: null,
    winReason: null,
  };
}

// ─── Bidding actions ──────────────────────────────────────────────────────────

export function actionBid(state: GameState, seat: Seat, amount: number): GameState {
  requirePhase(state, 'bidding');
  const hand = requireHand(state);
  const newBid = placeBid(hand.bidState, seat, amount);
  const newHand = { ...hand, bidState: newBid };
  const phase = newBid.complete ? 'naming_trump' : 'bidding';
  return { ...state, phase, currentHand: newHand };
}

export function actionPass(state: GameState, seat: Seat): GameState {
  requirePhase(state, 'bidding');
  const hand = requireHand(state);
  const newBid = passBid(hand.bidState, seat);
  const newHand = { ...hand, bidState: newBid };
  const phase = newBid.complete ? 'naming_trump' : 'bidding';
  return { ...state, phase, currentHand: newHand };
}

// ─── Trump ────────────────────────────────────────────────────────────────────

export function actionNameTrump(state: GameState, seat: Seat, trump: Suit): GameState {
  requirePhase(state, 'naming_trump');
  const hand = requireHand(state);
  if (seat !== hand.bidState.highBidderSeat) {
    throw new PinochleError('Only the bid winner names trump');
  }
  const newHand: HandState = {
    ...hand,
    trumpSuit: trump,
    passState: initPassState(),
  };
  return { ...state, phase: 'partner_passing', currentHand: newHand };
}

// ─── Pass ─────────────────────────────────────────────────────────────────────

export function actionPartnerSend(
  state: GameState,
  seat: Seat,
  cardIds: number[],
): GameState {
  requirePhase(state, 'partner_passing');
  const hand = requireHand(state);
  const winnerSeat = hand.bidState.highBidderSeat!;

  const { passState, hands } = partnerSendCards(
    hand.passState!,
    hand.hands,
    seat,
    winnerSeat,
    cardIds,
  );

  const newHand: HandState = { ...hand, hands, passState };
  return { ...state, phase: 'winner_returning', currentHand: newHand };
}

export function actionWinnerReturn(
  state: GameState,
  seat: Seat,
  cardIds: number[],
): GameState {
  requirePhase(state, 'winner_returning');
  const hand = requireHand(state);
  if (seat !== hand.bidState.highBidderSeat) {
    throw new PinochleError('Only the bid winner returns cards');
  }

  const { passState, hands } = winnerReturnCards(
    hand.passState!,
    hand.hands,
    seat,
    cardIds,
  );

  // Score meld immediately after the pass exchange
  const trump = hand.trumpSuit!;
  const meldBySeat = scoreMeldBySeat(hands, trump);
  const newHand: HandState = { ...hand, hands, passState, meldBySeat, trickState: null };

  // House rule: a player holding all eight 9s wins the game for their team instantly
  for (let s = 0 as Seat; s < 4; s++) {
    if (hasAllEightNines(hands[s as Seat])) {
      const winnerTeam = seatTeam(s as Seat);
      return {
        ...state,
        phase: 'game_complete',
        currentHand: newHand,   // keep the hand visible so the UI can show the meld
        winnerTeam,
        winReason: 'all_eight_nines',
      };
    }
  }

  return { ...state, phase: 'meld', currentHand: newHand };
}

// ─── Meld → Trick play transition ─────────────────────────────────────────────

export function actionStartTricks(state: GameState): GameState {
  requirePhase(state, 'meld');
  const hand = requireHand(state);
  const leadSeat = hand.bidState.highBidderSeat!;
  const trickState = initTrickState(leadSeat);
  const newHand: HandState = { ...hand, trickState };
  return { ...state, phase: 'trick_play', currentHand: newHand };
}

// ─── Trick play ───────────────────────────────────────────────────────────────

export function actionPlayCard(
  state: GameState,
  seat: Seat,
  cardId: number,
): GameState {
  requirePhase(state, 'trick_play');
  const hand = requireHand(state);
  const trump = hand.trumpSuit!;

  const { trickState, hands } = playCard(
    hand.trickState!,
    hand.hands,
    seat,
    cardId,
    trump,
  );

  const newHand: HandState = { ...hand, hands, trickState };

  if (!isTrickPlayComplete(trickState)) {
    return { ...state, currentHand: newHand };
  }

  // All 12 tricks done — score the hand
  return finalizeHand({ ...state, currentHand: newHand });
}

// ─── Hand finalization ────────────────────────────────────────────────────────

function finalizeHand(state: GameState): GameState {
  const hand = requireHand(state);
  const bidState = hand.bidState;
  const winnerSeat = bidState.highBidderSeat!;
  const tricks = hand.trickState!.completed;
  const trump = hand.trumpSuit!;
  const meldBySeat = hand.meldBySeat!;

  const {
    countersByTeam, lastTrickWinnerTeam, teamTookTrick,
    meldByTeam, handScoreByTeam, bidTeamMade,
  } = scoreHand({
    bidWinnerSeat: winnerSeat,
    bidAmount: bidState.currentBid,
    meldBySeat,
    tricks,
  });

  const result: HandResult = {
    handNumber: hand.handNumber,
    dealerSeat: hand.dealerSeat,
    bidWinnerSeat: winnerSeat,
    bidAmount: bidState.currentBid,
    trumpSuit: trump,
    meldBySeat,
    countersByTeam,
    teamTookTrick,
    meldByTeam,
    handScoreByTeam,
    bidTeamMade,
  };

  const bidTeam = seatTeam(winnerSeat);
  const newScores: [number, number] = [
    state.scores[0] + handScoreByTeam[0],
    state.scores[1] + handScoreByTeam[1],
  ];

  const winnerTeam = detectWinner(state.scores, handScoreByTeam, bidTeam, bidTeamMade);

  if (winnerTeam !== null) {
    return {
      ...state,
      phase: 'game_complete',
      scores: newScores,
      currentHand: null,
      handHistory: [...state.handHistory, result],
      winnerTeam,
      winReason: 'score',
    };
  }

  return {
    ...state,
    phase: 'hand_complete',
    scores: newScores,
    currentHand: { ...hand, trickState: hand.trickState },
    handHistory: [...state.handHistory, result],
  };
}

// Advance to the next hand (called after players have seen the hand_complete summary).
export function actionNextHand(state: GameState, seed?: number): GameState {
  requirePhase(state, 'hand_complete');
  // Dealer rotates one seat clockwise (top→right→bottom→left on screen)
  const nextDealer = ((state.dealerSeat + 3) % 4) as Seat;
  const nextHandNumber = state.handNumber + 1;
  return {
    ...state,
    phase: 'bidding',
    dealerSeat: nextDealer,
    handNumber: nextHandNumber,
    currentHand: dealNewHand(nextHandNumber, nextDealer, seed),
  };
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

function dealNewHand(handNumber: number, dealerSeat: Seat, seed?: number): HandState {
  const rng = seed !== undefined ? makePrng(seed + handNumber) : Math.random;
  const deck = shuffle(createDeck(), rng);
  const hands = dealHands(deck);

  return {
    handNumber,
    dealerSeat,
    hands,
    bidState: initBidState(dealerSeat),
    trumpSuit: null,
    passState: null,
    meldBySeat: null,
    trickState: null,
  };
}

function requirePhase(state: GameState, phase: GameState['phase']): void {
  if (state.phase !== phase) {
    throw new PinochleError(`Expected phase ${phase}, got ${state.phase}`);
  }
}

function requireHand(state: GameState): HandState {
  if (!state.currentHand) throw new PinochleError('No active hand');
  return state.currentHand;
}
