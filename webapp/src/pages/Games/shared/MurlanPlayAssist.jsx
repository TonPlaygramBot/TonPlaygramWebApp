import React, { useRef, useState } from 'react';

const suits = { '♠': 'spades', '♣': 'clubs', '♦': 'diamonds', '♥': 'hearts' };
function cardName({ rank, suit }) {
  if (rank === 'JB') return 'Black joker';
  if (rank === 'JR') return 'Red joker';
  return rank + ' of ' + suits[suit];
}

export default function MurlanPlayAssist({
  hand,
  selected,
  label,
  message,
  error,
  onToggle,
  onHint
}) {
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef(null);
  const close = () => {
    setExpanded(false);
    toggle.current?.focus({ preventScroll: true });
  };
  return (
    <div
      className="absolute inset-x-0 z-10 mx-auto flex items-center justify-center gap-2 px-3 pointer-events-none"
      style={{ bottom: 'calc(clamp(182px, 32vh, 232px) + env(safe-area-inset-bottom, 0px))' }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && expanded) {
          event.preventDefault();
          close();
        }
      }}
    >
      <button
        type="button"
        ref={toggle}
        aria-expanded={expanded}
        aria-controls="murlan-rack"
        onClick={() => setExpanded((value) => !value)}
        className="pointer-events-auto min-h-11 rounded-xl border border-white/25 bg-slate-950/90 px-3 text-xs font-bold text-slate-100"
      >
        {expanded ? 'Done' : 'Hand'}
      </button>
      <span
        role="status"
        aria-atomic="true"
        className={`max-w-[55vw] rounded-xl px-2 py-2 text-center text-xs font-bold shadow-lg ${error ? 'bg-red-950 text-red-100' : 'bg-slate-950/90 text-amber-100'}`}
      >
        {error || message}
      </span>
      {expanded && (
        <div
          id="murlan-rack"
          role="group"
          aria-label="Cards in your hand"
          className="absolute bottom-full left-1/2 mb-2 grid w-[94vw] max-w-md -translate-x-1/2 gap-1 overflow-y-auto rounded-2xl border border-white/20 bg-slate-950/95 p-2 shadow-xl pointer-events-auto"
          style={{
            gridTemplateColumns: 'repeat(auto-fit, minmax(44px, 1fr))',
            maxHeight: 'min(36dvh, 224px)'
          }}
        >
          {hand.map((card) => {
            const active = selected.includes(card.id);
            const red = card.suit === '♦' || card.suit === '♥' || card.rank === 'JR';
            return (
              <button
                key={card.id}
                type="button"
                aria-label={cardName(card)}
                aria-pressed={active}
                onClick={() => onToggle([card.id], !active)}
                className={`relative min-h-11 rounded-lg text-sm font-extrabold focus-visible:outline focus-visible:outline-offset-1 focus-visible:outline-amber-300 ${active ? 'bg-amber-300' : 'bg-white'} ${red ? 'text-red-800' : 'text-slate-900'}`}
              >
                {label(card)}
                {active && (
                  <span className="absolute right-1 top-0 text-xs" aria-hidden="true">
                    ✓
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
      <button
        type="button"
        onClick={onHint}
        title="Select the next legal move"
        className="pointer-events-auto min-h-11 rounded-xl border border-amber-200/40 bg-slate-950/90 px-3 text-xs font-bold text-amber-200"
      >
        Hint
      </button>
    </div>
  );
}
