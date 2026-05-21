import { motion } from 'framer-motion';
import type { Card } from '../types';
import { suitSymbol, suitColor } from '../types';

interface Props {
  card: Card;
  selected?: boolean;
  legal?: boolean;
  onClick?: () => void;
  small?: boolean;
  isMeld?: boolean;    // gold border during meld phase
  isNew?: boolean;     // yellow border for partner-passed cards
  dimmed?: boolean;    // dim non-meld cards
  rotate?: number;     // slight rotation for played trick cards (degrees)
}

export function CardView({ card, selected, legal, onClick, small, isMeld, isNew, dimmed, rotate }: Props) {
  const sym = suitSymbol(card.suit);
  const color = suitColor(card.suit);
  const isGrayed = legal === false;

  // Card dimensions — larger than before
  const w = small ? 48 : 64;
  const h = small ? 72 : 96;

  // Corner text sizes
  const rankSize = small ? 'text-xs' : 'text-sm';
  const symSize  = small ? 'text-xs' : 'text-sm';

  const borderShadow = selected
    ? 'border-blue-500 shadow-lg shadow-blue-400/50 ring-2 ring-blue-400'
    : isMeld
    ? 'border-yellow-400 shadow-md shadow-yellow-400/40 ring-1 ring-yellow-300'
    : isNew
    ? 'border-yellow-300 ring-2 ring-yellow-200 animate-pulse shadow-md shadow-yellow-300/40'
    : 'border-gray-200 shadow-md shadow-black/20';

  // Fan containers (GameScreen / PassPanel) handle lift for `selected` via animated top/y.
  // Only lift here for meld/new states (grid context, not fan).
  const liftClass = (isMeld || isNew) ? '-translate-y-1' : '';

  return (
    <motion.button
      whileTap={onClick && !isGrayed ? { scale: 0.94 } : {}}
      onClick={onClick && !isGrayed ? onClick : undefined}
      style={{ minWidth: w, width: w, minHeight: h, height: h, rotate: rotate ? `${rotate}deg` : undefined }}
      className={[
        'relative select-none rounded-lg border-2 bg-white font-bold transition-all',
        borderShadow,
        liftClass,
        isGrayed || dimmed ? 'opacity-40 cursor-not-allowed' : onClick ? 'cursor-pointer' : 'cursor-default',
      ].join(' ')}
    >
      {/* Top-left corner index */}
      <div className={`absolute top-0.5 left-1 flex flex-col items-center leading-none ${color}`}>
        <span className={`${rankSize} font-bold leading-none`}>{card.rank}</span>
        <span className={`${symSize} leading-none`}>{sym}</span>
      </div>

      {/* Bottom-right corner index — rotated 180° so it reads upside-down */}
      <div className={`absolute bottom-0.5 right-1 flex flex-col items-center leading-none rotate-180 ${color}`}>
        <span className={`${rankSize} font-bold leading-none`}>{card.rank}</span>
        <span className={`${symSize} leading-none`}>{sym}</span>
      </div>
    </motion.button>
  );
}

export function CardBack({ small }: { small?: boolean }) {
  const w = small ? 48 : 64;
  const h = small ? 72 : 96;
  return (
    <div
      className="rounded-lg border-2 border-red-900 bg-gradient-to-br from-red-700 to-red-900 flex items-center justify-center shadow-md shadow-black/30"
      style={{ minWidth: w, width: w, minHeight: h, height: h }}
    >
      <div
        className="rounded border border-red-300/40 flex items-center justify-center"
        style={{ width: w - 8, height: h - 8 }}
      >
        <div className="text-red-200/50 text-center leading-none select-none" style={{ fontSize: small ? 11 : 15 }}>
          ♦♠<br />♣♥
        </div>
      </div>
    </div>
  );
}
