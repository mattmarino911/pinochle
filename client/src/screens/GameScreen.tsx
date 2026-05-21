import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { socket } from '../socket';
import type { Card, Seat, ScopedGameView } from '../types';
import { suitSymbol, suitColor, relPos } from '../types';
import { seatTeam } from '../utils';
import { scoreMeldCards } from '../scoreMeld';
import ScoreBar from '../components/ScoreBar';
import BidPanel from '../components/BidPanel';
import TrumpPanel from '../components/TrumpPanel';
import PassPanel from '../components/PassPanel';
import GameLog from '../components/GameLog';
import EndOfHandModal from '../components/EndOfHandModal';
import ChatPanel from '../components/ChatPanel';
import { CardView, CardBack } from '../components/CardView';

// Small rotation applied to each played card based on screen position
const TRICK_ROTATE: Record<string, number> = { bottom: 0, left: -5, top: 3, right: 5 };

// Direction cards slide toward when a trick is swept
const SWEEP_XY: Record<string, { x: number; y: number }> = {
  top:    { x: 0,    y: -90 },
  bottom: { x: 0,    y:  90 },
  left:   { x: -90,  y: 0   },
  right:  { x:  90,  y: 0   },
};

interface Props {
  view: ScopedGameView;
  onLeave: () => void;
}

// Suit order: S → D → C → H. Within each suit: A, 10, K, Q, J, 9.
const SUIT_ORDER: Record<string, number> = { S: 0, D: 1, C: 2, H: 3 };
const RANK_ORDER: Record<string, number> = { A: 0, '10': 1, K: 2, Q: 3, J: 4, '9': 5 };

function sortHand(hand: Card[]): Card[] {
  return [...hand].sort((a, b) => {
    const sd = SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
    return sd !== 0 ? sd : RANK_ORDER[a.rank] - RANK_ORDER[b.rank];
  });
}

export default function GameScreen({ view, onLeave }: Props) {
  const [selectedCard, setSelectedCard] = useState<number | null>(null);
  const [meldSelectedIds, setMeldSelectedIds] = useState<Set<number>>(new Set());
  const [handModalDismissed, setHandModalDismissed] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);

  // Trick display state machine:
  //  'playing'  — cards being played this trick (currentPlays)
  //  'showing'  — all 4 cards visible after trick completes (600 ms pause)
  //  'sweeping' — cards animate toward winner (450 ms)
  //  'hidden'   — empty cross between tricks
  const [trickDisplay, setTrickDisplay] = useState<'playing' | 'showing' | 'sweeping' | 'hidden'>('hidden');
  const sweepDirRef = useRef<'top' | 'bottom' | 'left' | 'right'>('bottom');
  const prevTrickCountRef = useRef(0);
  // Store sweep timer IDs so they can be cancelled if a new trick starts early
  const sweepT1Ref = useRef<ReturnType<typeof setTimeout>>();
  const sweepT2Ref = useRef<ReturnType<typeof setTimeout>>();

  // Deal animation
  const [isDealing, setIsDealing] = useState(true);
  const dealTimerRef = useRef<ReturnType<typeof setTimeout>>();

  // Shuffle screen between hands
  const [showShuffle, setShowShuffle] = useState(false);
  const isFirstHandRef = useRef(true);
  const shuffleTimerRef = useRef<ReturnType<typeof setTimeout>>();

  // Double-pinochle announcement
  const [dpName, setDpName] = useState<string | null>(null);
  const dpTimerRef = useRef<ReturnType<typeof setTimeout>>();

  // Easter egg: exactly 3 players meld exactly 6 points → The Great Satan
  const [showGreatSatan, setShowGreatSatan] = useState(false);
  const greatSatanFiredRef = useRef(false);

  const mySeat = view.mySeat as Seat;

  // Reset meld selection when entering meld phase (start empty — player selects manually)
  useEffect(() => {
    if (view.phase === 'meld') {
      setMeldSelectedIds(new Set());
    }
  }, [view.phase]);

  // Reset modal dismiss, trick state, and deal animation when a new hand starts
  useEffect(() => {
    setHandModalDismissed(false);
    prevTrickCountRef.current = 0;
    clearTimeout(sweepT1Ref.current);
    clearTimeout(sweepT2Ref.current);
    setTrickDisplay('hidden');

    // Show shuffle screen between hands (skip hand 1)
    if (isFirstHandRef.current) {
      isFirstHandRef.current = false;
    } else {
      setShowShuffle(true);
      clearTimeout(shuffleTimerRef.current);
      shuffleTimerRef.current = setTimeout(() => setShowShuffle(false), 2800);
    }

    // Staggered deal: 12 cards × 55 ms + 300 ms buffer
    setIsDealing(true);
    clearTimeout(dealTimerRef.current);
    dealTimerRef.current = setTimeout(() => setIsDealing(false), view.myHand.length * 55 + 300);
    return () => {
      clearTimeout(dealTimerRef.current);
      clearTimeout(shuffleTimerRef.current);
    };
  }, [view.handNumber]); // eslint-disable-line react-hooks/exhaustive-deps

  // When a card is played, cancel any pending sweep timers and enter 'playing' mode
  useEffect(() => {
    if ((view.trickState?.plays?.length ?? 0) > 0) {
      clearTimeout(sweepT1Ref.current);
      clearTimeout(sweepT2Ref.current);
      setTrickDisplay('playing');
    }
  }, [view.trickState?.plays?.length]);

  // When a trick completes: pause 600 ms so all 4 cards are visible, then sweep, then hide
  useEffect(() => {
    const count = view.trickState?.completedTricks?.length ?? 0;
    if (count > prevTrickCountRef.current && count > 0) {
      const tricks = view.trickState!.completedTricks;
      const winner = tricks[tricks.length - 1].winnerSeat;
      sweepDirRef.current = relPos(mySeat, winner) as 'top' | 'bottom' | 'left' | 'right';
      setTrickDisplay('showing');
      sweepT1Ref.current = setTimeout(() => setTrickDisplay('sweeping'), 600);
      sweepT2Ref.current = setTimeout(() => setTrickDisplay('hidden'), 1050);
      prevTrickCountRef.current = count;
      return () => { clearTimeout(sweepT1Ref.current); clearTimeout(sweepT2Ref.current); };
    }
    prevTrickCountRef.current = count;
  }, [view.trickState?.completedTricks?.length, mySeat]); // eslint-disable-line react-hooks/exhaustive-deps

  // Flash announcement when anyone has double pinochle (detected on trick_play start)
  useEffect(() => {
    if (view.phase !== 'trick_play' || !view.meldBySeat) return;
    for (let s = 0; s < 4; s++) {
      if ((view.meldBySeat as any)[s]?.pinochle === 40) {
        const name = view.seats[s]?.name ?? `Seat ${s}`;
        setDpName(name);
        clearTimeout(dpTimerRef.current);
        dpTimerRef.current = setTimeout(() => setDpName(null), 3500);
        break;
      }
    }
  }, [view.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // Easter egg: exactly 3 players with exactly 6 meld points → The Great Satan
  useEffect(() => {
    if (!view.meldBySeat || greatSatanFiredRef.current) return;
    const sixers = view.meldBySeat.filter(m => m.total === 6).length;
    if (sixers === 3) {
      greatSatanFiredRef.current = true;
      setShowGreatSatan(true);
      setTimeout(() => setShowGreatSatan(false), 6000);
    }
  }, [view.meldBySeat]);

  // Reset easter egg flag each hand so it can fire again next hand
  useEffect(() => {
    greatSatanFiredRef.current = false;
    setShowGreatSatan(false);
  }, [view.handNumber]);

  // ── Game over ────────────────────────────────────────────────────────────
  if (view.phase === 'game_complete') {
    const myTeam = seatTeam(mySeat);
    const won = view.winnerTeam === myTeam;
    const isEightNines = view.winReason === 'all_eight_nines';

    // Find which seat triggered the all-8-nines win
    const eightNinesSeat = isEightNines
      ? ([0, 1, 2, 3] as const).find(s => view.meldBySeat?.[s]?.allEightNines)
      : undefined;
    const eightNinesName = eightNinesSeat != null
      ? (view.seats[eightNinesSeat]?.name ?? `Seat ${eightNinesSeat}`)
      : null;

    return (
      <div className="flex flex-col items-center justify-center h-full gap-6 px-4" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {isEightNines && (
          <div className="bg-yellow-400/20 border border-yellow-400/50 rounded-2xl px-6 py-4 text-center">
            <p className="text-yellow-300 font-black text-2xl leading-tight">🎱 All Eight 9s!</p>
            <p className="text-yellow-200/80 text-sm mt-1">{eightNinesName} had every 9 in the deck</p>
          </div>
        )}
        <div className="text-center">
          <p className="text-6xl mb-4">{won ? '🎉' : '😞'}</p>
          <h1 className="text-3xl font-bold text-white">{won ? 'You Win!' : 'You Lose'}</h1>
          {!isEightNines && (
            <p className="text-white/60 mt-1">
              {view.scores[myTeam]} — {view.scores[myTeam === 0 ? 1 : 0]}
            </p>
          )}
        </div>
        <button
          onClick={onLeave}
          className="px-8 py-3 bg-white text-green-900 font-semibold rounded-xl active:scale-95 transition-transform"
        >
          New Game
        </button>
      </div>
    );
  }

  // ── End of hand modal ────────────────────────────────────────────────────
  const lastHand = view.handHistory[view.handHistory.length - 1];
  const showEndOfHand = view.phase === 'hand_complete' && lastHand && !handModalDismissed;

  // ── Trick play ───────────────────────────────────────────────────────────
  const myTurn = view.phase === 'trick_play' && view.trickState?.currentTurn === mySeat;
  const myMeldDeclared = (view.meldDeclaredBy ?? [false, false, false, false])[mySeat];

  function playCard(cardId: number) {
    if (!myTurn) return;
    socket.emit('trick:play', { cardId });
    setSelectedCard(null);
  }

  function declareMeld() {
    socket.emit('meld:declare', { cardIds: [...meldSelectedIds] });
  }

  function toggleMeldCard(cardId: number) {
    setMeldSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(cardId)) next.delete(cardId); else next.add(cardId);
      return next;
    });
  }

  // ── Action panel (bidding / trump / passing only — meld handled separately) ─
  function renderActionPanel() {
    switch (view.phase) {
      case 'bidding':
        return view.bidState ? <BidPanel bidState={view.bidState} mySeat={mySeat} dealerSeat={view.dealerSeat} /> : null;
      case 'naming_trump':
        return view.bidState?.highBidderSeat != null
          ? <TrumpPanel bidWinnerSeat={view.bidState.highBidderSeat} mySeat={mySeat} />
          : null;
      case 'partner_passing':
      case 'winner_returning':
        return view.bidState?.highBidderSeat != null && view.passPhase
          ? <PassPanel
              passPhase={view.passPhase}
              mySeat={mySeat}
              bidWinnerSeat={view.bidState.highBidderSeat}
              myHand={view.myHand}
              partnerPassedCardIds={view.partnerPassedCardIds}
            />
          : null;
      default:
        return null;
    }
  }

  // ── Seat helpers ─────────────────────────────────────────────────────────
  function seatAtPos(pos: 'top' | 'left' | 'right') {
    const offsets = { top: 2, right: 1, left: 3 };
    return ((mySeat + offsets[pos]) % 4) as Seat;
  }

  const topSeat = seatAtPos('top');
  const rightSeat = seatAtPos('right');
  const leftSeat = seatAtPos('left');

  // ── Small face-up card (for meld display) ────────────────────────────────
  function renderSmallCard(card: Card) {
    return (
      <div
        key={card.id}
        className={`w-7 h-10 rounded bg-white border border-gray-300 flex flex-col justify-between px-0.5 py-0.5 ${suitColor(card.suit)}`}
      >
        <span className="text-xs font-bold leading-none">{card.rank}</span>
        <span className="text-xs text-center leading-none">{suitSymbol(card.suit)}</span>
      </div>
    );
  }

  // ── Opponent area (card backs + meld display during meld phase) ──────────
  function renderOpponentHand(seat: Seat, orientation: 'top' | 'left' | 'right') {
    const info = view.seats[seat];
    const isCurrentTurn = view.trickState?.currentTurn === seat;
    const isBidder = view.bidState?.highBidderSeat === seat;
    const meldTotal = view.meldBySeat ? view.meldBySeat[seat].total : null;
    const declared = (view.meldDeclaredBy ?? [false, false, false, false])[seat];
    const declaredCards = (view.meldDisplayCards ?? [[], [], [], []])[seat];
    const inMeld = view.phase === 'meld';
    const isDealer = seat === view.dealerSeat;
    const isUnder = seat === ((view.dealerSeat + 3) % 4);
    const bidAction = (view.phase === 'bidding' && view.bidState && !view.bidState.complete)
      ? view.bidState.bidsBySeat[seat]
      : null;

    const isVertical = orientation === 'left' || orientation === 'right';
    const CARD_W = 48, CARD_H = 72, OVERLAP = 12;
    const count = info.cardCount;
    const visible = Math.min(count, 12);
    const fanWidth = isVertical ? CARD_W : CARD_W + OVERLAP * Math.max(visible - 1, 0);
    const fanHeight = isVertical ? CARD_H + OVERLAP * Math.max(visible - 1, 0) : CARD_H;

    return (
      <div className="flex flex-col items-center gap-1">
        {/* Name tag */}
        <div className="flex items-center gap-1.5 flex-wrap justify-center">
          {isDealer && (
            <span className="text-xs bg-white/20 text-white font-bold px-1 py-0.5 rounded leading-none">D</span>
          )}
          {isUnder && (
            <span className="text-xs bg-orange-500/80 text-white font-bold px-1 py-0.5 rounded leading-none">Under</span>
          )}
          <span className={`text-xs whitespace-nowrap ${isCurrentTurn ? 'text-yellow-300 font-bold' : 'text-white/60'}`}>
            {info.name}
          </span>
          {/* Thinking dots for bots on their turn */}
          {info.type === 'bot' && isCurrentTurn && (
            <span className="flex gap-0.5 ml-0.5">
              {[0, 150, 300].map(delay => (
                <span key={delay} className="w-1 h-1 rounded-full bg-yellow-300 animate-bounce" style={{ animationDelay: `${delay}ms` }} />
              ))}
            </span>
          )}
          {bidAction !== null && bidAction !== undefined && (
            <span className={`text-xs font-bold px-1 py-0.5 rounded leading-none ${
              bidAction === 'pass' ? 'text-white/35' : 'text-yellow-300 bg-yellow-400/15'
            }`}>
              {bidAction === 'pass' ? 'Pass' : bidAction}
            </span>
          )}
          {isBidder && view.trumpSuit && (
            <span className={`text-sm font-bold ${suitColor(view.trumpSuit)}`}>
              {suitSymbol(view.trumpSuit)}
            </span>
          )}
          {inMeld && meldTotal !== null && declared && (
            <span className="text-xs bg-yellow-500/80 text-yellow-900 font-bold px-1 rounded">
              {meldTotal}
            </span>
          )}
        </div>

        {/* Meld display or card backs */}
        {inMeld ? (
          <div className="flex flex-wrap gap-0.5 justify-center max-w-36">
            {declared
              ? declaredCards.length > 0
                ? declaredCards.map(c => renderSmallCard(c))
                : <span className="text-white/30 text-xs">no meld</span>
              : <span className="text-white/30 text-xs italic">thinking…</span>
            }
          </div>
        ) : (
          <div className="relative" style={{ width: fanWidth, height: fanHeight }}>
            {Array.from({ length: visible }).map((_, i) => (
              <div
                key={i}
                className="absolute"
                style={isVertical ? { top: i * OVERLAP, left: 0 } : { left: i * OVERLAP, top: 0 }}
              >
                <CardBack small />
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ── Meld score summary strip (shown during trick play) ───────────────────
  function renderMeldSummary() {
    if (view.phase !== 'trick_play' || !view.meldBySeat) return null;
    const myTeam = seatTeam(mySeat);
    const oppTeam: 0 | 1 = myTeam === 0 ? 1 : 0;
    // Sum meld for each team (seats 0&2 = team 0, seats 1&3 = team 1)
    const teamMeld: [number, number] = [
      view.meldBySeat[0].total + view.meldBySeat[2].total,
      view.meldBySeat[1].total + view.meldBySeat[3].total,
    ];
    return (
      <div className="flex gap-3 items-center text-xs bg-black/30 rounded-lg px-3 py-1">
        <span className="text-white/40 uppercase tracking-wide">Meld</span>
        <span className="text-green-300 font-bold">Us {teamMeld[myTeam]}</span>
        <span className="text-white/30">|</span>
        <span className="text-red-300 font-bold">Them {teamMeld[oppTeam]}</span>
      </div>
    );
  }

  // ── Live counter tally (A / 10 / K = 1 pt each) ─────────────────────────
  function renderCounterTally() {
    if (view.phase !== 'trick_play') return null;
    const completed = view.trickState?.completedTricks ?? [];
    if (completed.length === 0) return null;
    const myTeam = seatTeam(mySeat);
    const oppTeam: 0 | 1 = myTeam === 0 ? 1 : 0;
    const counters: [number, number] = [0, 0];
    const counterRanks = new Set(['A', '10', 'K']);
    for (const trick of completed) {
      const team = seatTeam(trick.winnerSeat);
      for (const play of trick.plays) {
        if (counterRanks.has(play.card.rank)) counters[team]++;
      }
    }
    return (
      <div className="flex gap-3 items-center text-xs bg-black/30 rounded-lg px-3 py-1">
        <span className="text-white/40 uppercase tracking-wide">Play pts</span>
        <span className="text-green-300 font-bold">Us {counters[myTeam]}</span>
        <span className="text-white/30">|</span>
        <span className="text-red-300 font-bold">Them {counters[oppTeam]}</span>
      </div>
    );
  }

  // ── Center trick area — + (cross) pattern ────────────────────────────────
  function renderTrickArea() {
    const ts = view.trickState;
    const currentPlays = ts?.plays ?? [];
    const completed = ts?.completedTricks ?? [];
    const lastCompleted = completed.length > 0 ? completed[completed.length - 1] : null;

    const isSweeping = trickDisplay === 'sweeping';
    const showingCompleted = trickDisplay === 'showing' || trickDisplay === 'sweeping';

    const displayPlays =
      trickDisplay === 'playing'  ? currentPlays :
      showingCompleted            ? (lastCompleted?.plays ?? []) :
      [];

    const sweepXY = SWEEP_XY[sweepDirRef.current];

    function trickSlot(pos: 'top' | 'bottom' | 'left' | 'right') {
      const play = displayPlays.find(p => relPos(mySeat, p.seat) === pos);
      const isWinner = trickDisplay === 'showing' && lastCompleted && play && play.seat === lastCompleted.winnerSeat;
      return (
        <div className={`w-12 h-[72px] rounded-lg flex items-center justify-center ${play ? '' : 'border border-white/10'}`}>
          {play ? (
            <motion.div
              key={play.card.id}
              initial={{ scale: 0.6, opacity: 0, x: 0, y: 0 }}
              animate={isSweeping ? {
                x: sweepXY.x,
                y: sweepXY.y,
                opacity: 0,
                scale: 0.7,
                rotate: TRICK_ROTATE[pos],
              } : {
                scale: 1,
                opacity: showingCompleted ? 0.85 : 1,
                x: 0,
                y: 0,
                rotate: TRICK_ROTATE[pos],
              }}
              transition={isSweeping
                ? { duration: 0.42, ease: 'easeIn' }
                : { duration: 0.18, type: 'spring', stiffness: 260, damping: 20 }
              }
              className={[
                'relative w-12 h-[72px] rounded-lg bg-white border-2 shadow-md',
                isWinner
                  ? 'border-yellow-400 ring-2 ring-yellow-300 shadow-yellow-300/40'
                  : showingCompleted ? 'border-gray-300' : 'border-gray-200',
              ].join(' ')}
            >
              <div className={`absolute top-0.5 left-1 flex flex-col items-center leading-none ${suitColor(play.card.suit)}`}>
                <span className="text-xs font-bold leading-none">{play.card.rank}</span>
                <span className="text-xs leading-none">{suitSymbol(play.card.suit)}</span>
              </div>
              <div className={`absolute bottom-0.5 right-1 flex flex-col items-center leading-none rotate-180 ${suitColor(play.card.suit)}`}>
                <span className="text-xs font-bold leading-none">{play.card.rank}</span>
                <span className="text-xs leading-none">{suitSymbol(play.card.suit)}</span>
              </div>
            </motion.div>
          ) : (
            <span className="text-white/10 text-lg">·</span>
          )}
        </div>
      );
    }

    const empty = <div className="w-12 h-[72px]" />;

    // Trump badge: show only when the cross is empty between tricks
    const trumpBadge = view.trumpSuit && trickDisplay === 'hidden' ? (
      <div className={`flex flex-col items-center justify-center leading-none ${suitColor(view.trumpSuit)}`}>
        <span className="text-xl">{suitSymbol(view.trumpSuit)}</span>
        <span className="text-white/30 text-xs">trump</span>
      </div>
    ) : null;

    return (
      <div className="flex flex-col items-center gap-0.5">
        {/* "X won" — shown only during the static pause before sweep */}
        <div className="h-4 flex items-center justify-center">
          {trickDisplay === 'showing' && lastCompleted && (
            <motion.span
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-yellow-300/70 text-xs font-medium"
            >
              ✦ {view.seats[lastCompleted.winnerSeat]?.name ?? `Seat ${lastCompleted.winnerSeat}`} won
            </motion.span>
          )}
        </div>
        <div className="grid grid-cols-3 gap-1">
          {empty}
          {trickSlot('top')}
          {empty}
          {trickSlot('left')}
          <div className="w-12 h-[72px] flex items-center justify-center">
            {trumpBadge}
          </div>
          {trickSlot('right')}
          {empty}
          {trickSlot('bottom')}
          {empty}
        </div>
      </div>
    );
  }

  // ── Meld phase layout (full-screen bottom section) ───────────────────────
  function renderMeldPhase() {
    if (view.phase !== 'meld') return null;

    const sorted = sortHand(view.myHand);
    const myMeldTotal = view.meldBySeat?.[mySeat]?.total ?? 0;

    return (
      <div className="flex flex-col items-center gap-3 w-full">
        {/* Header */}
        <div className="flex items-center gap-2">
          <span className="text-yellow-300 font-bold text-base uppercase tracking-wide">Meld Phase</span>
          {view.trumpSuit && (
            <span className={`text-lg font-bold ${suitColor(view.trumpSuit)}`}>
              {suitSymbol(view.trumpSuit)} trump
            </span>
          )}
        </div>

        {/* Declare button or confirmed badge + face-up meld cards */}
        {/* Live score from currently selected cards */}
        {(() => {
          const selectedCards = sorted.filter(c => meldSelectedIds.has(c.id));
          const liveScore = view.trumpSuit
            ? scoreMeldCards(selectedCards, view.trumpSuit)
            : 0;

          return myMeldDeclared ? (
            <div className="flex flex-col items-center gap-2">
              <div className="flex items-center gap-2 px-4 py-1.5 bg-green-800/60 rounded-xl">
                <span className="text-green-300 font-semibold text-sm">Meld laid down</span>
                <span className="text-xs bg-yellow-400 text-yellow-900 font-bold px-2 py-0.5 rounded">
                  {myMeldTotal} pts
                </span>
              </div>
              {/* Face-up meld cards — same as opponent display */}
              <div className="flex flex-wrap gap-0.5 justify-center max-w-xs">
                {(view.meldDisplayCards?.[mySeat] ?? []).length > 0
                  ? (view.meldDisplayCards![mySeat]).map(c => renderSmallCard(c))
                  : <span className="text-white/30 text-xs">no meld</span>
                }
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1">
              <button
                onClick={declareMeld}
                className="px-8 py-3 bg-yellow-400 text-yellow-900 font-bold text-base rounded-xl hover:bg-yellow-300 active:scale-95 transition-transform shadow-lg shadow-yellow-900/30"
              >
                Lay Down Meld{liveScore > 0 ? ` (${liveScore} pts)` : ''}
              </button>
            </div>
          );
        })()}

        {/* Hand — two rows of 6 small cards; every card fully visible for easy meld selection */}
        <div className="flex flex-col gap-1 items-center">
          {[sorted.slice(0, 6), sorted.slice(6)].map((row, ri) => (
            <div key={ri} className="flex gap-1">
              {row.map(card => (
                <CardView
                  key={card.id}
                  card={card}
                  small
                  isMeld={meldSelectedIds.has(card.id)}
                  onClick={myMeldDeclared ? undefined : () => toggleMeldCard(card.id)}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ── My hand (trick play + other phases) — overlapping fan ───────────────
  function renderMyHand() {
    if (view.phase === 'meld') return null;
    if (view.phase === 'partner_passing' || view.phase === 'winner_returning') return null;

    const sorted = sortHand(view.myHand);
    const n = sorted.length;
    if (n === 0) return null;

    // Fit all cards in ~320 px — cards overlap so only the corner (rank + suit) shows
    // on all but the last card. Spread = pixels between consecutive card left-edges.
    const CARD_W = 48;
    const CARD_H = 72;
    const MAX_FAN_W = 320;
    const spread = n > 1 ? Math.round((MAX_FAN_W - CARD_W) / (n - 1)) : 0;
    const totalW  = n > 1 ? CARD_W + spread * (n - 1) : CARD_W;

    return (
      // pt-6 leaves room above so the selected-card lift doesn't clip
      <div className="pt-6 flex justify-center w-full">
        <div className="relative" style={{ width: totalW, height: CARD_H }}>
          {sorted.map((card, i) => {
            const isSelected = selectedCard === card.id;
            return (
            <motion.div
              key={card.id}
              className="absolute"
              style={{ left: i * spread, zIndex: isSelected ? 50 : i + 1 }}
              initial={{ opacity: 0, y: 20 }}
              animate={{
                opacity: 1,
                y: isDealing ? 0 : isSelected ? -22 : 0,
              }}
              transition={{
                delay: isDealing ? i * 0.055 : 0,
                duration: isDealing ? 0.22 : 0.15,
                ease: 'easeOut',
              }}
            >
              <CardView
                card={card}
                small
                selected={selectedCard === card.id}
                onClick={myTurn ? () => {
                  if (selectedCard === card.id) playCard(card.id);
                  else setSelectedCard(card.id);
                } : undefined}
              />
            </motion.div>
            );
          })}
        </div>
      </div>
    );
  }

  // Safe-area insets for iPhone X+ notch / home indicator
  const safeStyle: React.CSSProperties = {
    paddingTop: 'env(safe-area-inset-top)',
    paddingBottom: 'env(safe-area-inset-bottom)',
  };

  return (
    <div className="flex flex-col h-dvh" style={safeStyle}>
      <ScoreBar view={view} onLeaveRequest={() => setShowLeaveConfirm(true)} />

      <div className="relative flex-1 flex flex-col overflow-hidden">
        {/* Shuffle screen between hands */}
        <AnimatePresence>
          {showShuffle && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.35 }}
              className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
            >
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15, duration: 0.35 }}
                className="text-center px-8"
              >
                <p className="text-white font-bold text-xl leading-snug">
                  Shuffling, burning one for yo mama,
                  <br />and dealing…
                </p>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Leave-game confirmation */}
        <AnimatePresence>
          {showLeaveConfirm && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
            >
              <motion.div
                initial={{ scale: 0.93, opacity: 0, y: 12 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.93, opacity: 0, y: 12 }}
                transition={{ duration: 0.15 }}
                className="bg-gray-900 rounded-2xl p-6 mx-4 w-full max-w-xs text-center shadow-2xl border border-white/10"
              >
                <p className="text-white font-bold text-lg mb-1">Leave game?</p>
                <p className="text-white/50 text-sm mb-5">A bot will fill your seat until you rejoin.</p>
                <div className="flex gap-3">
                  <button
                    onClick={() => setShowLeaveConfirm(false)}
                    className="flex-1 py-3 rounded-xl bg-white/10 text-white font-semibold active:bg-white/20 transition-colors"
                  >
                    Stay
                  </button>
                  <button
                    onClick={onLeave}
                    className="flex-1 py-3 rounded-xl bg-red-600 text-white font-semibold active:bg-red-700 transition-colors"
                  >
                    Leave
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Double pinochle announcement */}
        <AnimatePresence>
          {dpName && (
            <motion.div
              initial={{ opacity: 0, scale: 0.6, y: -40 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.85, y: -20 }}
              transition={{ type: 'spring', stiffness: 320, damping: 22 }}
              className="absolute inset-0 flex items-center justify-center z-40 pointer-events-none"
            >
              <div className="bg-black/85 backdrop-blur-sm rounded-2xl px-8 py-5 text-center shadow-2xl border border-yellow-400/60">
                <p className="text-yellow-300 font-black text-3xl leading-tight drop-shadow-lg">
                  {dpName} loves the DP!
                </p>
                <p className="text-yellow-400/70 text-sm mt-1 font-semibold">Double Pinochle 🃏🃏</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Easter egg: The Great Satan */}
        <AnimatePresence>
          {showGreatSatan && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4 }}
              className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-black/80 cursor-pointer"
              onClick={() => setShowGreatSatan(false)}
            >
              <motion.img
                src="/great-satan.jpg"
                alt="The Great Satan"
                initial={{ scale: 0.85, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.85, opacity: 0 }}
                transition={{ duration: 0.35 }}
                className="w-72 max-w-xs rounded-2xl shadow-2xl"
              />
              <motion.p
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className="text-white/50 text-xs mt-4"
              >
                Tap to dismiss
              </motion.p>
            </motion.div>
          )}
        </AnimatePresence>

        <GameLog handHistory={view.handHistory} mySeat={mySeat} />

        <div className="flex-1 flex flex-col items-center justify-between py-1 px-2">
          {/* Top player (partner) */}
          <div className="flex justify-center">
            {renderOpponentHand(topSeat, 'top')}
          </div>

          {/* Score strips (trick play only) */}
          <div className="flex flex-col items-center gap-1">
            {renderMeldSummary()}
            {renderCounterTally()}
          </div>

          {/* Middle row: left, center, right */}
          <div className="flex items-center justify-center gap-3">
            {renderOpponentHand(leftSeat, 'left')}
            {view.phase === 'trick_play' ? renderTrickArea() : (
              <div className="w-32 h-14" />
            )}
            {renderOpponentHand(rightSeat, 'right')}
          </div>

          {/* Bottom section */}
          <div className="flex flex-col items-center gap-2 w-full">
            {/* Meld phase takes over the bottom */}
            {renderMeldPhase()}

            {/* Action panels for other phases */}
            {view.phase !== 'meld' && (
              <AnimatePresence mode="wait">
                {renderActionPanel() && (
                  <motion.div
                    key={view.phase}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    className="w-full bg-black/30 rounded-xl px-2"
                  >
                    {renderActionPanel()}
                  </motion.div>
                )}
              </AnimatePresence>
            )}

            {/* My dealer / under badge + my bid action during bidding */}
            <div className="flex gap-1.5 items-center">
              {mySeat === view.dealerSeat && (
                <span className="text-xs bg-white/20 text-white font-bold px-1.5 py-0.5 rounded leading-none">D</span>
              )}
              {mySeat === ((view.dealerSeat + 3) % 4) && (
                <span className="text-xs bg-orange-500/80 text-white font-bold px-1.5 py-0.5 rounded leading-none">Under</span>
              )}
              {view.phase === 'bidding' && view.bidState && !view.bidState.complete &&
                view.bidState.bidsBySeat[mySeat] !== null && (
                <span className={`text-xs font-bold px-1.5 py-0.5 rounded leading-none ${
                  view.bidState.bidsBySeat[mySeat] === 'pass'
                    ? 'text-white/40'
                    : 'text-yellow-300 bg-yellow-400/15'
                }`}>
                  {view.bidState.bidsBySeat[mySeat] === 'pass' ? 'Pass' : view.bidState.bidsBySeat[mySeat]}
                </span>
              )}
            </div>
            {renderMyHand()}
            {myTurn && selectedCard && (
              <p className="text-yellow-300 text-xs animate-pulse">Tap card again to play</p>
            )}
            {myTurn && !selectedCard && (
              <p className="text-white/50 text-xs">Your turn — tap a card</p>
            )}
          </div>
        </div>
      </div>

      {showEndOfHand && (
        <EndOfHandModal
          result={lastHand}
          mySeat={mySeat}
          newScores={view.scores}
          onDismiss={() => setHandModalDismissed(true)}
        />
      )}

      <ChatPanel mySeat={mySeat} />
    </div>
  );
}
