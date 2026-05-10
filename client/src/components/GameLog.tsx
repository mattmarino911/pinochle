import { useState } from 'react';
import type { HandResult, Seat } from '../types';
import { suitSymbol } from '../types';
import { seatTeam } from '../utils';

interface Props {
  handHistory: HandResult[];
  mySeat: Seat;
}

export default function GameLog({ handHistory, mySeat }: Props) {
  const [open, setOpen] = useState(false);
  const myTeam = seatTeam(mySeat);
  const oppTeam = myTeam === 0 ? 1 : 0;

  return (
    <div className={`absolute right-0 top-0 h-full transition-all ${open ? 'w-52' : 'w-8'} bg-black/40 z-20`}>
      <button
        onClick={() => setOpen(o => !o)}
        className="absolute -left-7 top-1/2 -translate-y-1/2 bg-black/40 text-white/60 px-1 py-3 rounded-l text-xs hover:text-white"
      >
        {open ? '›' : '‹'}
      </button>

      {open && (
        <div className="p-2 overflow-y-auto h-full pt-8">
          <p className="text-white/50 text-xs uppercase tracking-wider mb-2">Game Log</p>
          {handHistory.length === 0 && (
            <p className="text-white/30 text-xs">No hands yet</p>
          )}
          {[...handHistory].reverse().map(h => (
            <div key={h.handNumber} className="mb-3 text-xs border-b border-white/10 pb-2">
              <div className="flex justify-between text-white/60 mb-0.5">
                <span>Hand {h.handNumber}</span>
                <span>{suitSymbol(h.trumpSuit)} {h.bidAmount}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-green-300">Us: {h.handScoreByTeam[myTeam] >= 0 ? '+' : ''}{h.handScoreByTeam[myTeam]}</span>
                <span className="text-red-300">Them: {h.handScoreByTeam[oppTeam] >= 0 ? '+' : ''}{h.handScoreByTeam[oppTeam]}</span>
              </div>
              {!h.bidTeamMade && (
                <p className="text-red-400 text-center">Set!</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
