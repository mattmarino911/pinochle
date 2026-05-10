import { useState } from 'react';
import { socket } from '../socket';
import type { BidStateView, Seat } from '../types';

interface Props {
  bidState: BidStateView;
  mySeat: Seat;
  dealerSeat: Seat;
}

export default function BidPanel({ bidState, mySeat, dealerSeat }: Props) {
  const isMyTurn = bidState.currentTurn === mySeat && !bidState.passed[mySeat];
  const minBid = Math.max(25, bidState.currentBid + 1);
  const [amount, setAmount] = useState(minBid);

  // Under player = left of dealer; they're forced to at least 25 if others pass
  const underPlayer = ((dealerSeat + 1) % 4) as Seat;
  const iAmUnder = mySeat === underPlayer;

  // Forced: all other seats passed, no bids yet — under player must bid MIN_BID
  const activePlayers = ([0, 1, 2, 3] as const).filter(s => !bidState.passed[s]);
  const isForced = activePlayers.length === 1 && bidState.currentBid === 0 && activePlayers[0] === mySeat;

  if (!isMyTurn) {
    return (
      <div className="text-center text-white/60 text-sm py-3">
        {bidState.passed[mySeat]
          ? 'You passed'
          : `Waiting for Seat ${bidState.currentTurn}…`}
      </div>
    );
  }

  function doBid() {
    socket.emit('bid:place', { amount });
  }

  function doPass() {
    socket.emit('bid:pass', {});
  }

  return (
    <div className="flex flex-col gap-3 items-center py-3">
      {iAmUnder && !isForced && (
        <p className="text-orange-300 text-xs font-semibold">
          You are Under — in for at least 25
        </p>
      )}
      {isForced && (
        <p className="text-yellow-300 text-xs font-medium">
          All others passed — you must bid at least 25
        </p>
      )}
      <p className="text-white text-sm font-medium">Your bid</p>
      <div className="flex items-center gap-4">
        <button
          onClick={() => setAmount(a => Math.max(minBid, a - 1))}
          className="w-11 h-11 rounded-full bg-white/20 text-white font-bold text-xl active:bg-white/40 transition-colors"
        >−</button>
        <span className="text-white text-2xl font-bold w-12 text-center">{amount}</span>
        <button
          onClick={() => setAmount(a => a + 1)}
          className="w-11 h-11 rounded-full bg-white/20 text-white font-bold text-xl active:bg-white/40 transition-colors"
        >+</button>
      </div>
      <div className="flex gap-3">
        <button
          onClick={doBid}
          className="px-6 py-3 bg-white text-green-900 font-semibold rounded-lg text-base active:scale-95 transition-transform"
        >
          Bid {amount}
        </button>
        <button
          onClick={doPass}
          disabled={isForced || iAmUnder}
          className="px-6 py-3 bg-white/20 text-white rounded-lg text-base active:scale-95 transition-transform disabled:opacity-30 disabled:cursor-not-allowed"
        >
          Pass
        </button>
      </div>
      {bidState.currentBid > 0 && (
        <p className="text-white/50 text-xs">Current high: {bidState.currentBid}</p>
      )}
    </div>
  );
}
