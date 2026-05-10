import { useState } from 'react';
import { socket } from '../socket';
import type { Card, PassPhase, Seat } from '../types';
import { CardView } from './CardView';
import { partnerSeat } from '../utils';

interface Props {
  passPhase: PassPhase;
  mySeat: Seat;
  bidWinnerSeat: Seat;
  myHand: Card[];
  partnerPassedCardIds?: number[]; // IDs of the 4 cards partner sent (for bid winner)
}

const SUIT_ORDER: Record<string, number> = { S: 0, D: 1, C: 2, H: 3 };
const RANK_ORDER: Record<string, number> = { A: 0, '10': 1, K: 2, Q: 3, J: 4, '9': 5 };

function sortHand(hand: Card[]): Card[] {
  return [...hand].sort((a, b) => {
    const sd = SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
    return sd !== 0 ? sd : RANK_ORDER[a.rank] - RANK_ORDER[b.rank];
  });
}

export default function PassPanel({ passPhase, mySeat, bidWinnerSeat, myHand, partnerPassedCardIds = [] }: Props) {
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const partner = partnerSeat(bidWinnerSeat);

  const isPartner = mySeat === partner && passPhase === 'partner_sending';
  const isWinner = mySeat === bidWinnerSeat && passPhase === 'winner_returning';
  const isActive = isPartner || isWinner;

  if (!isActive) {
    return (
      <div className="text-center text-white/60 text-sm py-3">
        Pass in progress…
      </div>
    );
  }

  const sortedHand = sortHand(myHand);

  const partnerIdSet = new Set(partnerPassedCardIds);

  function toggleCard(id: number) {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < 4) next.add(id);
      return next;
    });
  }

  function sendCards() {
    if (selected.size !== 4) return;
    socket.emit('pass:send', { cardIds: [...selected] });
    setSelected(new Set());
  }

  const label = isPartner ? 'Send 4 cards to partner' : 'Return 4 cards to partner';

  // Overlapping fan — all cards fit in ~320 px regardless of hand size
  const n = sortedHand.length;
  const CARD_W = 48;
  const CARD_H = 72;
  const MAX_FAN_W = 320;
  const spread = n > 1 ? Math.round((MAX_FAN_W - CARD_W) / (n - 1)) : 0;
  const totalW  = n > 1 ? CARD_W + spread * (n - 1) : CARD_W;

  return (
    <div className="flex flex-col items-center gap-2 py-2">
      <p className="text-white text-sm font-medium">
        {label} ({selected.size}/4 selected)
      </p>
      {isWinner && partnerIdSet.size > 0 && (
        <p className="text-yellow-300 text-xs">
          ✦ Glowing cards came from your partner
        </p>
      )}
      {/* Fan layout — selected cards lift; partner cards glow */}
      <div className="pt-3 flex justify-center w-full">
        <div className="relative" style={{ width: totalW, height: CARD_H }}>
          {sortedHand.map((card, i) => (
            <div
              key={card.id}
              className="absolute"
              style={{
                left: i * spread,
                top: 0,
                zIndex: selected.has(card.id) ? i + 30 : i + 1,
              }}
            >
              <CardView
                card={card}
                small
                selected={selected.has(card.id)}
                isNew={partnerIdSet.has(card.id)}
                onClick={() => toggleCard(card.id)}
              />
            </div>
          ))}
        </div>
      </div>
      <button
        onClick={sendCards}
        disabled={selected.size !== 4}
        className="px-6 py-3 bg-white text-green-900 font-semibold rounded-lg text-base disabled:opacity-30 disabled:cursor-not-allowed active:scale-95 transition-transform"
      >
        Send 4 Cards
      </button>
    </div>
  );
}
