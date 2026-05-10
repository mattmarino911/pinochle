import type { MeldBySeat, Seat, SeatInfo } from '../types';
import { suitSymbol } from '../types';

interface Props {
  meldBySeat: MeldBySeat;
  seats: SeatInfo[];
  trumpSuit: string;
}

export default function MeldPanel({ meldBySeat, seats, trumpSuit }: Props) {
  return (
    <div className="flex flex-col gap-2 py-2 px-2">
      <p className="text-white/60 text-xs text-center uppercase tracking-wider">Meld — Trump {suitSymbol(trumpSuit as any)}</p>
      <div className="grid grid-cols-2 gap-2">
        {([0, 1, 2, 3] as Seat[]).map(seat => {
          const meld = meldBySeat[seat];
          const seatInfo = seats[seat];
          return (
            <div key={seat} className="bg-white/10 rounded-lg p-2 text-xs">
              <p className="text-white font-medium mb-1">{seatInfo.name}</p>
              {meld.run > 0 && <Row label="Run" val={meld.run} />}
              {meld.royalMarriage > 0 && <Row label="Royal marriage" val={meld.royalMarriage} />}
              {meld.marriages > 0 && <Row label="Marriages" val={meld.marriages} />}
              {meld.acesAround > 0 && <Row label="Aces around" val={meld.acesAround} />}
              {meld.kingsAround > 0 && <Row label="Kings around" val={meld.kingsAround} />}
              {meld.queensAround > 0 && <Row label="Queens around" val={meld.queensAround} />}
              {meld.jacksAround > 0 && <Row label="Jacks around" val={meld.jacksAround} />}
              {meld.pinochle > 0 && <Row label="Double pinochle" val={meld.pinochle} />}
              <div className="border-t border-white/20 mt-1 pt-1 flex justify-between">
                <span className="text-white/60">Total</span>
                <span className="text-yellow-300 font-bold">{meld.total}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Row({ label, val }: { label: string; val: number }) {
  return (
    <div className="flex justify-between text-white/70">
      <span>{label}</span>
      <span className="text-white">{val}</span>
    </div>
  );
}
