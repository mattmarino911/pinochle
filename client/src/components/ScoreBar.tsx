import type { ScopedGameView } from '../types';
import { suitSymbol } from '../types';

interface Props {
  view: ScopedGameView;
  onLeaveRequest?: () => void;
}

function ProgressBar({ score, color }: { score: number; color: string }) {
  const pct = Math.min(100, Math.max(0, (score / 150) * 100));
  return (
    <div className="w-full h-1 rounded-full bg-white/10 mt-0.5 overflow-hidden">
      <div
        className={`h-full rounded-full transition-all duration-500 ${color}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export default function ScoreBar({ view, onLeaveRequest }: Props) {
  const myTeam = view.mySeat % 2 as 0 | 1;
  const oppTeam = myTeam === 0 ? 1 : 0;

  const bid = view.bidState;
  const trump = view.trumpSuit;

  const usScore  = view.scores[myTeam];
  const themScore = view.scores[oppTeam];

  return (
    <div className="flex items-center gap-2 px-3 py-2 bg-black/40 text-white text-xs border-b border-white/5 relative">
      {/* Us score + bar */}
      <div className="flex flex-col w-16">
        <div className="flex items-baseline gap-1">
          <span className="text-white/50">Us</span>
          <span className={`text-base font-bold ${usScore < 0 ? 'text-red-400' : 'text-green-300'}`}>
            {usScore}
          </span>
        </div>
        <ProgressBar score={usScore} color="bg-green-400" />
      </div>

      {/* Center info */}
      <div className="flex-1 flex flex-col items-center gap-0.5 text-center">
        {bid && !bid.complete && (
          <span className="text-yellow-300 font-bold text-xs">
            Bid: {bid.currentBid > 0 ? bid.currentBid : '—'}
          </span>
        )}
        {bid?.complete && bid.currentBid > 0 && (
          <span className="text-yellow-200 text-xs">Bid: {bid.currentBid}</span>
        )}
        {trump && (
          <span className={`font-bold text-sm ${trump === 'H' || trump === 'D' ? 'text-red-400' : 'text-white'}`}>
            {suitSymbol(trump)} trump
          </span>
        )}
        <span className="text-white/30 text-xs">Hand {view.handNumber}</span>
      </div>

      {/* Them score + bar */}
      <div className="flex flex-col w-16 items-end">
        <div className="flex items-baseline gap-1">
          <span className={`text-base font-bold ${themScore < 0 ? 'text-red-400' : 'text-red-300'}`}>
            {themScore}
          </span>
          <span className="text-white/50">Them</span>
        </div>
        <ProgressBar score={themScore} color="bg-red-400" />
      </div>

      {/* Leave button — top-right corner, unobtrusive */}
      {onLeaveRequest && (
        <button
          onClick={onLeaveRequest}
          className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white/10 text-white/50 flex items-center justify-center text-sm active:bg-white/20 transition-colors"
          aria-label="Leave game"
        >
          ✕
        </button>
      )}
    </div>
  );
}
