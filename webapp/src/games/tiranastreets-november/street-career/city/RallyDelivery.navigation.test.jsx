import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {begin} from '../../revolucion/campaign.mjs';
import {preset} from '../../revolucion/session.mjs';
import {CITY_VENUES} from './venues.mjs';
import {eventSites, marchDistance} from './events.mjs';
import {actInCity,finishRallyDelivery,normalizeCity} from './careerCity.mjs';
import TiranaLive from './TiranaLive';

vi.mock('./VenuePanel',()=>({VenuePanel:()=>null}));
vi.mock('./CityCheckout',()=>({CityCheckout:()=>null}));

it('collects on foot, routes to the receiving street, and hands over without closing the rally',()=>{
  const before=globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  const host=document.createElement('div'),root=createRoot(host);
  const club=CITY_VENUES.find(v=>v.id==='blloku'), city=normalizeCity();
  const player={x:club.x,z:club.z,health:100};
  const resume=vi.fn();
  let march;
  const game={
    state:{players:{local:player}},profile:{city},canVisit:true,canSaveCity:true,setDestination:vi.fn(),
    cityAction:(id,action)=>actInCity(city,player,CITY_VENUES.find(v=>v.id===id),CITY_VENUES,action,Date.now()),
    rallyDelivery:action=>finishRallyDelivery(city,player,march,action,Date.now()),
    leaveDistrict:vi.fn()
  };
  const show=()=>act(()=>root.render(<TiranaLive game={game} onResume={resume} march={march?.status}/>));
  const button=title=>Array.from(host.querySelectorAll('button')).find(b=>b.textContent.startsWith(title));
  try {
    show();
    for(const name of ['Flaka','Fireworks','Masks','Goggles']) expect(button(name+' →')).toBeTruthy();
    act(()=>button('Masks →').click());
    expect(resume).toHaveBeenCalledOnce();
    const target=game.setDestination.mock.calls[0][0];
    const event=eventSites[city.parcel.district];
    expect(target.id).toBe('parcel');
    expect(marchDistance(event,target)).toBeLessThan(.01);
    Object.assign(player,{x:target.x,z:target.z});
    march={event,state:begin(0,false,{...preset('free'),career:true,district:event.district,count:30}),
      status:{joined:true,serial:3,district:event.district}};
    show();
    act(()=>button('Hand over to the crowd').click());
    show();
    expect(button('Hand over to the crowd')).toBeUndefined();
    expect(game.leaveDistrict).not.toHaveBeenCalled();
    expect(city.jobs).toBe(1);
    expect(host.textContent).toContain('28 XP');
    expect(march.state.duel.actors.filter(a=>a.supplies.mask)).toHaveLength(4);
  } finally {
    act(()=>root.unmount());
    globalThis.IS_REACT_ACT_ENVIRONMENT=before;
  }
});

it('routes to the gaming door separately from the host and finds all outdoor card tables',()=>{
  const before=globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  const host=document.createElement('div'),root=createRoot(host);
  const club=CITY_VENUES.find(v=>v.id==='blloku');
  const player={x:club.x,z:club.z,health:100};
  const game={state:{players:{local:player}},profile:{city:normalizeCity()},canVisit:true,setDestination:vi.fn()};
  const enter=vi.fn();
  const show=()=>act(()=>root.render(<TiranaLive game={game} onEnter={enter} onResume={()=>{}}/>));
  try {
    show();
    expect(host.querySelector('.tl-enter')).toBeNull();
    const filter=host.querySelector('.tl-games');
    const select=value=>act(()=>{filter.value=value;filter.dispatchEvent(new Event('change',{bubbles:true}));});
    select('parks');
    expect(host.querySelectorAll('button[aria-label^="Route to "]')).toHaveLength(12);
    select('poolroyale');
    act(()=>host.querySelector('button[aria-label="Route to '+club.name+'"]').click());
    const pin=game.setDestination.mock.calls[0][0];
    expect(pin.id).toBe('club-blloku');
    Object.assign(player,{x:pin.x,z:pin.z});
    show();
    act(()=>host.querySelector('.tl-enter').click());
    expect(enter).toHaveBeenCalledWith(club);
    player.carId='car';
    show();
    expect(host.querySelector('.tl-enter')).toBeNull();
  } finally {
    act(()=>root.unmount());
    globalThis.IS_REACT_ACT_ENVIRONMENT=before;
  }
});
