import React, { useEffect } from 'react';
import { SNAKE_FINAL_TILE } from '../../../lib/snakeRules.js';

const COLUMNS = 5;
const ROWS = Math.ceil(SNAKE_FINAL_TILE / COLUMNS);
const tokenColors = ['#fbbf24', '#67e8f9', '#fda4af', '#c4b5fd'];

function destination(rules, cell) {
  const value = rules?.[cell];
  const parsed = typeof value === 'object' && value !== null
    ? value.end ?? value.target ?? value.to : value;
  return Number.isInteger(Number(parsed)) && Number(parsed) > 0 ? Number(parsed) : null;
}

/** Read-only projection of the same match state. No rules, timers or wallet state here. */
export default function SnakeBoard2D({
  players = [], snakes, ladders, diceCells, diceEvent, slide,
  currentTurn, onSlideComplete, onRestore
}) {
  const slideId = slide?.id;
  useEffect(() => {
    // The 3D animation cannot acknowledge this move when a context is unavailable.
    // The match's existing slide-id guard makes restored/duplicate callbacks harmless.
    if (slideId != null) onSlideComplete?.(slideId, false);
  }, [slideId, onSlideComplete]);

  const byTile = new Map();
  players.forEach((player, index) => {
    const tile = Number(player.position) || 0;
    const occupants = byTile.get(tile) || [];
    occupants.push({ seat: index + 1, color: tokenColors[index % tokenColors.length] });
    byTile.set(tile, occupants);
  });
  const badges = (tile) => (byTile.get(tile) || []).map(({ seat, color }) => (
    <span key={seat} aria-label={`Player ${seat}`} style={{ backgroundColor: color }}
      className="inline-grid h-3 w-3 place-items-center rounded-full text-[9px] font-bold leading-none text-slate-950">
      {seat}
    </span>
  ));
  const rolled = diceEvent?.phase === 'end' && Array.isArray(diceEvent.values)
    ? diceEvent.values.join(' + ') : '';
  return (
    <div className="pointer-events-none absolute inset-x-3 bottom-[24%] top-[15%] z-40 flex justify-center">
      <div className="pointer-events-auto w-full max-w-[21rem] self-center overflow-y-auto rounded-xl border border-slate-700 bg-slate-950 p-2 text-center text-slate-50"
        style={{ maxHeight: '100%' }}>
        <div className="flex items-center justify-between gap-1">
          <p role="status" className="text-xs">2D board · 3D unavailable</p>
          <button type="button" onClick={onRestore} className="min-h-10 rounded-md bg-amber-300 px-3 text-xs font-bold text-slate-950">
            Restore 3D view
          </button>
        </div>
        <div aria-live="polite" aria-atomic="true" className="mb-1 min-h-4 text-xs">
          {Number.isInteger(currentTurn) ? `Turn: Player ${currentTurn + 1}` : 'Waiting for turn'}
          {diceEvent?.phase === 'start' ? ' · Rolling…' : rolled ? ` · Rolled ${rolled}` : ''}
        </div>
        <table aria-label="Snake and Ladder board" className="w-full table-fixed border-separate border-spacing-0.5 text-xs">
          <tbody>
            {Array.from({ length: ROWS }, (_, row) => {
              const base = (ROWS - row - 1) * COLUMNS + 1;
              const cells = Array.from({ length: COLUMNS }, (_, index) =>
                base + ((ROWS - row - 1) % 2 === 0 ? index : COLUMNS - index - 1));
              return (
                <tr key={row}>
                  {cells.map((tile) => {
                    if (tile > SNAKE_FINAL_TILE) return <td key={tile} aria-hidden="true" />;
                    const snake = destination(snakes, tile);
                    const ladder = destination(ladders, tile);
                    const isBonus = Number(diceCells?.[tile]) > 0;
                    const feature = snake ? `Snake to ${snake}` : ladder ? `Ladder to ${ladder}`
                      : tile === SNAKE_FINAL_TILE ? 'Finish' : isBonus ? 'Bonus die' : '';
                    const occupants = (byTile.get(tile) || []).map(({ seat }) => `Player ${seat}`);
                    return (
                      <td key={tile} aria-label={[`Tile ${tile}`, feature, ...occupants].filter(Boolean).join(', ')}
                        className={`h-5 rounded-sm px-0.5 tabular-nums ${snake ? 'bg-rose-950' : ladder ? 'bg-emerald-950' : 'bg-slate-800'}`}>
                        <span>{tile}</span>
                        {snake || ladder ? <span aria-hidden="true" className="ml-0.5 text-[10px]">{snake ? '↓' : '↑'}{snake || ladder}</span>
                          : feature && <span aria-hidden="true" className="ml-0.5 text-[10px]">{isBonus ? '+' : '★'}</span>}
                        {occupants.length > 0 && <div aria-hidden="true" className="flex flex-wrap justify-center gap-0.5">{badges(tile)}</div>}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="flex min-h-4 items-center justify-center gap-1 text-xs" aria-label="Players at start">
          <span>Start:</span>{badges(0)}
        </div>
      </div>
    </div>
  );
}
