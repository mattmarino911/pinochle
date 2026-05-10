import type { HandResult, Seat } from '../types';
import { suitSymbol } from '../types';
import { seatTeam } from '../utils';

interface Props {
  result: HandResult;
  mySeat: Seat;
  newScores: [number, number];
  onDismiss: () => void;
}

export default function EndOfHandModal({ result, mySeat, newScores, onDismiss }: Props) {
  const myTeam = seatTeam(mySeat);
  const oppTeam = myTeam === 0 ? 1 : 0;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50">
      <div className="bg-gray-900 rounded-2xl p-6 w-full max-w-xs mx-4 shadow-2xl text-white text-sm">
        <h2 className="text-center font-bold text-base mb-4">
          Hand {result.handNumber} — Trump {suitSymbol(result.trumpSuit)}
        </h2>

        <div className="grid grid-cols-3 gap-1 mb-4 text-xs text-center">
          <div />
          <div className="text-green-300 font-medium">Us</div>
          <div className="text-red-300 font-medium">Them</div>

          <div className="text-white/60 text-left">Meld</div>
          <div>{result.meldByTeam[myTeam]}</div>
          <div>{result.meldByTeam[oppTeam]}</div>

          <div className="text-white/60 text-left">Play</div>
          <div>{result.countersByTeam[myTeam]}</div>
          <div>{result.countersByTeam[oppTeam]}</div>

          <div className="text-white/60 text-left">Hand total</div>
          <div className={result.handScoreByTeam[myTeam] < 0 ? 'text-red-400 font-bold' : 'font-bold'}>
            {result.handScoreByTeam[myTeam]}
          </div>
          <div className={result.handScoreByTeam[oppTeam] < 0 ? 'text-red-400 font-bold' : 'font-bold'}>
            {result.handScoreByTeam[oppTeam]}
          </div>

          <div className="text-white/60 text-left">Running total</div>
          <div className="text-lg font-bold text-green-300">{newScores[myTeam]}</div>
          <div className="text-lg font-bold text-red-300">{newScores[oppTeam]}</div>
        </div>

        {!result.bidTeamMade && (
          <p className="text-red-400 text-center text-xs font-medium mb-3">
            Bid team went set (−{result.bidAmount})
          </p>
        )}

        <button
          onClick={onDismiss}
          className="w-full mt-2 py-2.5 bg-white/10 hover:bg-white/20 text-white font-semibold rounded-xl transition-colors"
        >
          Continue →
        </button>
        <p className="text-white/30 text-xs text-center mt-2">Next hand starts automatically</p>
      </div>
    </div>
  );
}
