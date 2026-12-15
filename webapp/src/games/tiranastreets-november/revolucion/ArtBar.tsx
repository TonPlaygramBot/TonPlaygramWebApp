import { touchAction } from '../touchActions';
import { artKinds, liveArtKinds, burstTimes, printImage, type ArtKind } from './artActions.mjs';
import type { ButtonHTMLAttributes } from 'react';
import type { Display } from './firstPerson.mjs';
import { novaPulses } from './arcade.mjs';
import type { Kit } from './arcade.mjs';

export type BindDisplay = (kind: Display) => ButtonHTMLAttributes<HTMLButtonElement>;

const labels = {
  egg: 'Toss an egg',
  tomato: 'Toss a tomato',
  flour: 'Print a flour stencil on the pavement',
  stone: 'Reveal a stone sculpture',
  flame: 'Reveal a glass bottle with a flame print',
  fireworks: 'Hold the festival light for nine fireworks bursts'
};

export const symbols = {
  flour: <><path fill="#fff1d1" d="M7 2h18l-1 6 4 19-3 3H7l-3-3L8 8Z"/>
    <path fill="#d92940" d="M7 5h18v2H7zM5 24h22v3H5z"/>
    <circle fill="#232844" cx="16" cy="16" r="7"/>
    <path stroke="#ffe7a0" fill="none" strokeLinecap="round" strokeWidth="1.6"
      d="M16 21v-9m0 4-3-2m3 5-3-2m3-1 3-2m-3 5 3-2"/></>,
  egg: <><path fill="#fff6d9" d="M16 3C10 3 5 15 5 20a11 10 0 0 0 22 0C27 15 22 3 16 3Z"/>
    <path d="M10 18q0-4 4-9" stroke="#dba35c" strokeWidth="2.5" strokeLinecap="round" fill="none"/></>,
  tomato: <><path fill="#ff534a" d="M16 9C1 3-3 28 16 29 35 28 31 3 16 9Z"/>
    <path fill="#a8ef73" d="M16 7l3-5 2 1-3 5 7-1-6 4 2 4-6-4-6 2 2-3-4-4Z"/>
    <path d="M8 19q0-3 2-4" stroke="#ffd8a1" strokeWidth="2.5" strokeLinecap="round"/></>,
  stone: <><path fill="#95edff" d="M2 18 9 8 21 4 30 18 24 27 9 28Z"/>
    <path fill="#5798df" d="m2 18 16-4 12 4-6 9-15 1Z"/><path fill="#2674b7" d="m18 14 3-10 9 14Z"/></>,
  flame: <><path fill="#ff7736" d="M7 14q3 4 5-1t1-11q9 5 8 13l5-5q6 15-9 20Q2 28 7 14Z"/>
    <path fill="#ffe98d" d="M11 23q5-2 5-10 9 11 0 15-5-1-5-5Z"/></>,
  fireworks: <><path stroke="#ffca60" strokeWidth="2.3" strokeLinecap="round"
    d="M16 3v7M16 21v8M3 16h7M22 16h7M7 7l5 5M20 20l5 5M25 7l-5 5M12 20l-5 5"/>
    <circle cx="16" cy="16" r="3" fill="white"/><path stroke="#ff7283" strokeWidth="3" strokeLinecap="round"
      d="M10 3v.1M3 22v.1M29 11v.1M22 29v.1"/></>
};

export const artKeys: Record<ArtKind, number> = { egg: 1, tomato: 2, stone: 3, flame: 4, fireworks: 5, flour: 8 };
export const quickItems = { stone:'chalk', flame:'flare', fireworks:'nova' } as const;
const quickLabels = { stone:'Guri', flame:'Flaka', fireworks:'Fishekzjarrë' };
const ingredients = { egg: 'Egg', tomato: 'Tomato', flour: 'Flour' };

export function ArtBar({ current, remaining, bind, held, choices, selected, equip, ammo }: {
  current?: ArtKind; remaining: number; bind: BindDisplay; held?: Display; choices?: readonly ArtKind[];
  ammo?: { chalk:number; flare:number; nova:number };
  selected?: Kit | null; equip?: (kind:Kit) => void;
}) {
  return <div className="rv-art" role="group" aria-label={equip ? 'Veprimet e shpejta' : 'Street art'}>
    {(choices ? artKinds : liveArtKinds).map(kind => {
      const ingredient = kind === 'egg' || kind === 'tomato' || kind === 'flour' ? ingredients[kind] : undefined;
      if (choices && !ingredient) return null;
      if (equip && (kind === 'stone' || kind === 'flame' || kind === 'fireworks')) {
        const item = quickItems[kind];
        const enabled = !current && ammo?.[item] !== 0;
        return <button key={kind} type="button" disabled={!enabled}
          aria-description={ammo && ammo[item] + ' left'}
          aria-label={quickLabels[kind]} title={quickLabels[kind]} aria-keyshortcuts={String(artKeys[kind])}
          data-active={selected === item} aria-pressed={selected === item} {...touchAction(() => equip(item), enabled)}>
          <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">{symbols[kind]}</svg>
          <kbd>{artKeys[kind]}</kbd>
          {ammo && <b className="rv-uses">{ammo[item]}</b>}
          {item === 'nova' ? <span>×{novaPulses}</span> : <span>{quickLabels[kind]}</span>}
        </button>;
      }
      return <button key={kind} type="button" aria-label={choices ? ingredient : labels[kind]}
      title={labels[kind]} aria-keyshortcuts={String(artKeys[kind])} disabled={!!current && held !== kind}
      data-needed={choices?.includes(kind)}
      data-active={current === kind} {...bind(kind)}>
      {(kind === 'stone' || kind === 'flame') &&
        <img alt="" src={printImage[kind]} draggable={false}
          onError={event => { event.currentTarget.hidden = true; }} />}
      <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">{symbols[kind]}</svg>
      <kbd>{artKeys[kind]}</kbd>
      {choices && <b>{ingredient}</b>}
      {kind === 'fireworks' && <span>×{burstTimes.length}</span>}
      {current === kind && <i style={{ transform: 'scaleX(' + remaining + ')' }}/>}
    </button>;
    })}
  </div>;
}
