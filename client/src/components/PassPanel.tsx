import { useState } from 'react';
import { socket } from '../socket';
import type { Card, PassPhase, Seat } from '../types';
import { suitSymbol, suitColor } from '../types';
import { CardView } from './CardView';
import { partnerSeat } from '../utils';

interface Props {
  passPhase: PassPhase;
  mySeat: Seat;
  bidWinnerSeat: Seat;
  myHand: Card[];
  partnerPassedCardIds?: number[];
}

const SUIT_ORDER: Record<string, number> = { S: 0, D: 1, C: 2, H: 3 };
const RANK_ORDER: Record<string, number> = { A: 0, '10': 1, K: 2, Q: 3, J: 4, '9': 5 };

function sortHand(hand: Card[]): Card[] {
  return [...hand].sort((a, b) => {
    const sd = SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
    return sd !== 0 ? sd : RANK_ORDER[a.rank] - RANK_ORDER[b.rank];
  });
}

// Small card pill used in the staging tray
function StagedCard({ card, onRemove }: { card: Card; onRemove: () => void }) {
  const color = suitColor(card.suit);
  return (
    <button
      onClick={onRemove}
      className="relative w-12 h-[72px] rounded-lg border-2 border-blue-400 bg-white shadow-lg shadow-blue-400/40 ring-2 ring-blue-300 active:scale-95 transition-transform"
    >
      <div className={`absolute top-0.5 left-1 flex flex-col items-center leading-none ${color}`}>
        <span className="text-xs font-bold leading-none">{card.rank}</span>
        <span className="text-xs leading-none">{suitSymbol(card.suit)}</span>
      </div>
      <div className={`absolute bottom-0.5 right-1 flex flex-col items-center leading-none rotate-180 ${color}`}>
        <span className="text-xs font-bold leading-none">{card.rank}</span>
        <span className="text-xs leading-none">{suitSymbol(card.suit)}</span>
      </div>
      {/* Tap-to-remove hint */}
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-blue-300/60 text-lg font-bold">×</span>
      </div>
    </button>
  );
}

export default function PassPanel({ passPhase, mySeat, bidWinnerSeat, myHand, partnerPassedCardIds = [] }: Props) {
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const partner = partnerSeat(bidWinnerSeat);

  const isPartner = mySeat === partner && passPhase === 'partner_sending';
  const isWinner  = mySeat === bidWinnerSeat && passPhase === 'winner_returning';
  const isActive  = isPartner || isWinner;

  if (!isActive) {
    return (
      <div className="text-center text-white/60 text-sm py-3">
        Pass in progress…
      </div>
    );
  }

  const sortedHand = sortHand(myHand);
  const partnerIdSet = new Set(partnerPassedCardIds);

  // Cards still in the fan (not staged)
  const fanCards = sortedHand.filter(c => !selected.has(c.id));
  // Cards in staging tray (in selection order — preserve insertion order via Set)
  const stagedCards = sortedHand.filter(c => selected.has(c.id));

  function stageCard(id: number) {
    if (selected.size >= 4) return;
    setSelected(prev => new Set([...prev, id]));
  }

  function unstageCard(id: number) {
    setSelected(prev => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }

  function sendCards() {
    if (selected.size !== 4) return;
    socket.emit('pass:send', { cardIds: [...selected] });
    setSelected(new Set());
  }

  const label = isPartner ? 'Send 4 cards to your partner' : 'Return 4 cards to your partner';
  const remaining = 4 - selected.size;

  // Fan layout for the hand
  const n = fanCards.length;
  const CARD_W = 48;
  const CARD_H = 72;
  const MAX_FAN_W = 320;
  const spread = n > 1 ? Math.round((MAX_FAN_W - CARD_W) / (n - 1)) : 0;
  const totalW  = n > 1 ? CARD_W + spread * (n - 1) : CARD_W;

  return (
    <div className="flex flex-col items-center gap-3 py-2 w-full">
      <p className="text-white text-sm font-medium">{label}</p>

      {isWinner && partnerIdSet.size > 0 && (
        <p className="text-yellow-300 text-xs">✦ Glowing cards came from your partner</p>
      )}

      {/* ── Staging tray ─────────────────────────────────────────────── */}
      <div className="flex flex-col items-center gap-1 w-full">
        <p className="text-white/40 text-xs uppercase tracking-wide">
          {selected.size === 0 ? 'Tap cards below to stage them' : `${selected.size} of 4 staged — tap to remove`}
        </p>
        <div className="flex gap-2 items-center justify-center min-h-[80px] w-full bg-black/20 rounded-xl px-3 py-2">
          {stagedCards.length === 0 ? (
            <span className="text-white/20 text-sm italic">empty</span>
          ) : (
            stagedCards.map(card => (
              <StagedCard key={card.id} card={card} onRemove={() => unstageCard(card.id)} />
            ))
          )}
          {/* Empty slot indicators */}
          {Array.from({ length: Math.max(0, 4 - stagedCards.length) }).map((_, i) => (
            <div
              key={`slot-${i}`}
              className="w-12 h-[72px] rounded-lg border-2 border-dashed border-white/15"
            />
          ))}
        </div>
      </div>

      {/* ── Fan hand ─────────────────────────────────────────────────── */}
      {fanCards.length > 0 ? (
        <div className="flex justify-center w-full">
          <div className="relative" style={{ width: totalW, height: CARD_H }}>
            {fanCards.map((card, i) => (
              <div
                key={card.id}
                className="absolute"
                style={{ left: i * spread, top: 0, zIndex: i + 1 }}
              >
                <CardView
                  card={card}
                  small
                  isNew={partnerIdSet.has(card.id)}
                  dimmed={selected.size >= 4}
                  onClick={selected.size < 4 ? () => stageCard(card.id) : undefined}
                />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <p className="text-white/30 text-sm italic">All cards staged</p>
      )}

      {/* ── Commit button ─────────────────────────────────────────────── */}
      <button
        onClick={sendCards}
        disabled={selected.size !== 4}
        className="px-6 py-3 bg-white text-green-900 font-semibold rounded-lg text-base disabled:opacity-30 disabled:cursor-not-allowed active:scale-95 transition-transform"
      >
        {remaining > 0 ? `Select ${remaining} more card${remaining === 1 ? '' : 's'}` : 'Send Cards →'}
      </button>
    </div>
  );
}
