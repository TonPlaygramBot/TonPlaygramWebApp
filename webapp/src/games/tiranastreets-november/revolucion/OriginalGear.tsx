import { Paintbrush, Sparkles } from 'lucide-react';
import { symbols, artKeys, quickItems } from './ArtBar';
import { artKinds, printImage, type ArtKind } from './artActions.mjs';
import { distance, type begin } from './campaign.mjs';
import { cheerStatus } from './cheer.mjs';
import { coveredByMotorbike } from './gear.mjs';
import type { NeonAction } from './neon.mjs';

type Activity = ArtKind | NeonAction | 'cheer';
const names = {
  egg: 'Egg', tomato: 'Tomato', stone: 'Stone', flame: 'Flame',
  fireworks: 'Fireworks', flour: 'Flour', laser: 'Laser', paintball: 'Paintball'
};

// This is a second entry point into the existing activities. Inventory and
// benefits always belong to the running attempt, including after a restart.
export function OriginalGear({ march, disabled, choose }: {
  march: ReturnType<typeof begin>, disabled: boolean, choose: (kind: Activity) => void
}) {
  const cheer = cheerStatus(march);
  const meters = (p: {x:number; z:number}) => Math.ceil(distance(p,march.player)) + ' m';
  return <section className="rv-original">
    <h3>Street activities <span lang="sq">Art dhe koleksione</span></h3>
    <div className="rv-original-actions">
      {artKinds.map(kind => <button key={kind} disabled={disabled} aria-keyshortcuts={(kind in quickItems ? 'Shift+' : '') + artKeys[kind]} onClick={() => choose(kind)}>
        {kind === 'flame' || kind === 'stone' ? <img src={printImage[kind]} alt="" /> :
          <svg viewBox="0 0 32 32" aria-hidden="true">{symbols[kind]}</svg>}
        {names[kind]}
      </button>)}
      <button disabled={disabled} aria-keyshortcuts="6" onClick={() => choose('laser')}><Sparkles />Laser</button>
      <button disabled={disabled} aria-keyshortcuts="7" onClick={() => choose('paintball')}><Paintbrush />Paintball</button>
    </div>
    <h3>Pickups <span>Walk over the rings</span></h3>
    <ul>
      {march.gearPickups.map(p => {
        const covered = march.equipped.motorbike && coveredByMotorbike(p.id);
        const worn = march.equipped[p.id];
        return <li key={p.id} data-on={worn || covered}>
          <img alt="" src={'/assets/tirana-streets/revolucion/gear-' + p.id + '.png'} />
          {p.name}
          <b>{covered ? 'Covered' : worn ? p.id === 'vest' ? Math.ceil(march.armor) + ' armor' : 'Equipped' : meters(p)}</b>
        </li>;
      })}
      <li data-on={march.cheer.taken}>
        <img alt="" src="/assets/tirana-streets/revolucion/cheer-bat.png" />Baseball bat
        {cheer === 'ready' ? <button disabled={disabled} onClick={() => choose('cheer')}>Cheer</button> :
          <b>{march.cheer.taken ? 'Next objective' : meters(march.cheer)}</b>}
      </li>
      {march.starMist && <li data-on={march.starMist.glove.taken}>
        <Sparkles size={20} />Builder’s glove<b>{march.starMist.glove.taken ? 'Equipped' : meters(march.starMist.glove)}</b>
      </li>}
    </ul>
  </section>;
}
