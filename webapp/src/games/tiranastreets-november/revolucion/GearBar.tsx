import { Check, Shield } from 'lucide-react';
import { coveredByMotorbike, gear, type GearId } from './gear.mjs';

export function GearBar({ equipped, armor, detailed = false }: {
  equipped: Record<GearId, boolean>; armor: number; detailed?: boolean;
}) {
  const counter = <strong className="rv-armor" data-empty={!armor} role="img" aria-label={armor + ' armor'}>
    <Shield size={14} />{armor}{detailed && ' armor'}
  </strong>;
  return <div className={detailed ? 'rv-gear-guide' : 'rv-gear'} role="group" aria-label="Mission gear">
    {detailed && <div className="rv-kicker">Mission gear {counter}</div>}
    {gear.map(({ id, name, benefit, color }) => {
      const active = equipped[id];
      const covered = equipped.motorbike && coveredByMotorbike(id);
      const status = covered ? 'Bonus from motorbike helmet' : active ? 'Equipped' : 'Not collected';
      const label = name + ' · ' + status;
      return <div className="rv-gear-item" key={id} data-equipped={active} data-covered={covered} title={label}>
        <div className="rv-gear-icon" role="img" aria-label={detailed ? status : name + ' · ' + status}
          style={active || covered ? { borderColor: color, backgroundColor: color + '26' } : undefined}>
          <img src={'/assets/tirana-streets/revolucion/gear-' + id + '.png'} alt="" draggable={false} />
          {covered ? <Shield size={12} strokeWidth={3} style={{ backgroundColor: color }} /> :
            active && <Check size={12} strokeWidth={4} style={{ backgroundColor: color }} />}
        </div>
        {detailed && <div><b style={{ color }}>{name}{covered && ' · Covered'}</b>{benefit}</div>}
      </div>;
    })}
    {detailed ? <p>The motorbike helmet covers the mask, goggles and hard hat. Bonuses apply once. Gear resets with each attempt.</p> : counter}
  </div>;
}
