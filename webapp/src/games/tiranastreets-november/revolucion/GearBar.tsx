import { Check, Shield } from 'lucide-react';
import { gear, type GearId } from './gear.mjs';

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
      const status = active ? 'Equipped' : 'Not collected';
      return <div className="rv-gear-item" key={id} data-equipped={active}>
        <div className="rv-gear-icon" role="img" aria-label={detailed ? status : name + ' · ' + status}
          style={active ? { borderColor: color, backgroundColor: color + '26' } : undefined}>
          <img src={'/assets/tirana-streets/revolucion/gear-' + id + '.png'} alt="" draggable={false} />
          {active && <Check size={12} strokeWidth={4} style={{ backgroundColor: color }} />}
        </div>
        {detailed && <div><b style={{ color }}>{name}</b>{benefit}</div>}
      </div>;
    })}
    {detailed ? <p>Walk over gear to equip it. Gear resets on restart and at the next mission.</p> : counter}
  </div>;
}
