import React from 'react';

const same = (point, r, c) => point?.r === r && point?.c === c;

export default function CheckersFlatBoard({ board, selected, legalMoves, onSquare, onReload, onExit }) {
  return (
    <div className="pointer-events-none absolute inset-x-3 bottom-[17%] top-[23%] z-10 flex justify-center">
      <section aria-label="Playable 2D checkers" className="pointer-events-auto w-full max-w-[min(22rem,49dvh)] self-center rounded-xl border border-slate-600 bg-slate-950 p-2">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-white">2D board · 3D unavailable</p>
          <div className="flex gap-1">
            <button type="button" onClick={onReload} className="min-h-11 rounded-lg bg-cyan-800 px-2 text-xs font-semibold text-white">
              Reload 3D
            </button>
            <button type="button" onClick={onExit} className="min-h-11 rounded-lg border border-slate-500 px-2 text-xs font-semibold text-white">
              Return to lobby
            </button>
          </div>
        </div>
        <table aria-label="Checkers board" className="w-full table-fixed border-separate border-spacing-0">
          <tbody>
            {board.map((row, r) => (
              <tr key={r}>
                {row.map((piece, c) => {
                  const square = String.fromCharCode(65 + c) + (8 - r);
                  const chosen = same(selected, r, c);
                  const source = legalMoves.some(move => same(move.from, r, c));
                  const destination = legalMoves.some(move => same(move.from, selected?.r, selected?.c) && same(move, r, c));
                  const dark = (r + c) % 2 === 1;
                  const label = `${square} ${piece ? `${piece.side} ${piece.king ? 'king' : 'checker'}` : 'empty'}`;
                  return (
                    <td key={c} aria-label={label} className={dark ? 'bg-slate-700' : 'bg-amber-100'}>
                      <button
                        type="button" aria-label={`${label}${destination ? ', legal destination' : ''}`}
                        aria-pressed={source ? chosen : undefined}
                        disabled={!source && !destination}
                        onClick={() => onSquare(r, c)}
                        className={`relative grid aspect-square w-full place-items-center focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 ${chosen ? 'ring-2 ring-inset ring-amber-300' : ''}`}
                      >
                        {piece && (
                          <span aria-hidden="true" className={`grid h-[72%] w-[72%] place-items-center rounded-full border text-[11px] font-bold ${piece.side === 'light' ? 'border-amber-700 bg-amber-50 text-slate-900' : 'border-slate-100 bg-slate-950 text-white'}`}>
                            {piece.king ? 'K' : ''}
                          </span>
                        )}
                        {destination && <span aria-hidden="true" className="h-1/3 w-1/3 rounded-full bg-cyan-300" />}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
