import { socket } from '../socket';
import type { Seat, Suit } from '../types';
import { suitSymbol } from '../types';

interface Props {
  bidWinnerSeat: Seat;
  mySeat: Seat;
}

const SUITS: Suit[] = ['S', 'H', 'D', 'C'];

export default function TrumpPanel({ bidWinnerSeat, mySeat }: Props) {
  // Only the bid winner sees the trump-selection buttons.
  // Everyone else already sees the bidder's name highlighted in the seat info —
  // no extra panel needed.
  if (bidWinnerSeat !== mySeat) return null;

  function nameTrump(suit: Suit) {
    socket.emit('trump:name', { suit });
  }

  return (
    <div className="flex flex-col items-center gap-3 py-3">
      <p className="text-white font-medium text-sm">Name trump</p>
      <div className="flex gap-3">
        {SUITS.map(suit => (
          <button
            key={suit}
            onClick={() => nameTrump(suit)}
            className={`w-14 h-14 rounded-xl bg-white text-2xl font-bold shadow active:scale-95 transition-transform ${
              suit === 'H' || suit === 'D' ? 'text-red-600' : 'text-gray-900'
            }`}
          >
            {suitSymbol(suit)}
          </button>
        ))}
      </div>
    </div>
  );
}
