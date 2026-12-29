// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { toWorld } from '../../revolucion/cityWalk.mjs';
import { CareerDistricts } from './CareerDistricts';
import type { GuestContext } from './CareerMarchGuests';
import { CareerMarch } from './careerMarch.mjs';
import { cityEvents } from './events.mjs';
import type { StreetSimulation, StreetIntent } from '../StreetSimulation.mjs';

type Args = ConstructorParameters<typeof CareerDistricts>;
const now=7*12*60000+60000;
const event=cityEvents(now,null).find(e=>e.phase==='riot')!;
const at=(x:number,z=-3)=>toWorld(event.district,{x,z});
const intent=(fire=false)=>({x:0,y:0,yaw:0,pitch:0,fast:false,fire} as StreetIntent);
const flush=()=>new Promise(r=>setTimeout(r,0));

function fixture(ready=Promise.resolve(true)) {
  vi.spyOn(Date,'now').mockReturnValue(now);
  const renderer={yaw:0,pitch:0,quality:'battery',marchPose:undefined,careerCharacterId:'turi'};
  let guests:GuestContext;
  const update=vi.fn(), dispose=vi.fn(), enable=vi.fn(), stop=vi.fn();
  class View {
    constructor(_scene:unknown,_camera:unknown,context:GuestContext){guests=context;}
    ready=ready;
    update=update;
    dispose=dispose;
  }
  class Audio {
    enable=enable;
    dispose=stop;
    cue=vi.fn();
    tick=vi.fn();
    arcade=vi.fn();
  }
  const load=vi.fn(async()=>({CareerMarch,CareerMarchView:View,MarchAudio:Audio}));
  const city=new CareerDistricts(renderer as unknown as Args[0],load as unknown as Args[1]);
  return {city,load,renderer,update,dispose,enable,stop,get guests(){return guests;}};
}
afterEach(()=>{vi.restoreAllMocks();});

it('keeps the selected player out of the streamed protest through a district refresh',async()=>{
  const scene=fixture();
  scene.renderer.careerCharacterId='venue-guest-14';
  scene.city.sync([event],at(0));
  await flush();
  const roster=()=>Array.from(scene.guests.roster.values()).flat(2).map(guest=>guest.id);
  expect(roster()).toHaveLength(19);
  expect(roster()).toContain('venue-guest-13');
  expect(roster()).not.toContain('venue-guest-14');
  scene.city.sync([{...event,serial:event.serial+7}],at(1));
  expect(roster()).not.toContain('venue-guest-14');
  scene.city.dispose();
});

it('streams once near the far end of a march, reuses the cast and releases it outside the exit band',async()=>{
  const {city,load,update,dispose,stop}=fixture();
  city.sync([event],at(146));
  expect(load).not.toHaveBeenCalled();
  const p=at(5,-70);
  city.sync([event],p);
  city.sync([event],p);
  expect(city.status(p,true)?.loading).toBe(true);
  expect(city.join(event.serial,p,false,1)).toBe(false);
  await flush();
  expect(city.status(p,false)?.canJoin).toBe(false);
  expect(city.status(p,true)?.canJoin).toBe(true);
  expect(city.join(event.serial+1,p,false,1)).toBe(false);
  expect(city.join(event.serial,p,true,1)).toBe(true);
  const visit=city.active!;
  city.draw(1/60);
  expect(update).toHaveBeenCalledWith(visit.state,1/60,true,[]);
  city.leave();
  city.sync([event],at(160));
  expect(city.active).toBe(visit);
  expect(load).toHaveBeenCalledTimes(1);
  city.sync([event],at(176));
  expect(dispose).toHaveBeenCalledTimes(1);
  expect(stop).toHaveBeenCalledTimes(1);
  expect(city.active).toBeUndefined();
  city.sync([event],p);
  await flush();
  expect(city.active).toBe(visit);
  city.dispose();
  expect(dispose).toHaveBeenCalledTimes(2);
});

it('does not resurrect a late GLB load after leaving free roam',async()=>{
  let finish!:(ready:boolean)=>void;
  const {city,dispose,update}=fixture(new Promise<boolean>(resolve=>{finish=resolve;}));
  city.sync([event],at(0));
  await flush();
  city.dispose();
  finish(true);
  await flush();
  city.draw(.1);
  expect(dispose).toHaveBeenCalledTimes(1);
  expect(update).not.toHaveBeenCalled();
  expect(city.active).toBeUndefined();
});

it('keeps the city playable during an asset failure and retries after cooldown',async()=>{
  const {city,load}=fixture();
  vi.spyOn(console,'warn').mockImplementation(()=>{});
  load.mockRejectedValueOnce(new Error('network'));
  city.sync([event],at(0));
  await flush();
  expect(city.status(at(0),true)?.hint).toMatch(/retrying/);
  city.sync([event],at(0));
  expect(load).toHaveBeenCalledTimes(1);
  vi.mocked(Date.now).mockReturnValue(now+31000);
  city.sync([event],at(0));
  await flush();
  expect(city.status(at(0),true)?.canJoin).toBe(true);
  city.dispose();
});

it('only an active event can be joined and recovery waits for voluntary exit',async()=>{
  const {city,load,enable}=fixture();
  const p=at(2);
  city.sync([{...event,phase:'gathering'}],p);
  await flush();
  const m=city.active;
  expect(city.join(event.serial,p,false,1)).toBe(false);
  city.sync([event],p);
  expect(city.join(event.serial,p,false,.3)).toBe(true);
  expect(enable).toHaveBeenLastCalledWith(true,.3);
  city.pause();
  expect(enable).toHaveBeenLastCalledWith(false);
  city.resume(.5);
  city.sync([{...event,phase:'recovery'}],p);
  expect(city.active).toBe(m);
  expect(city.joined).toBe(true);
  expect(city.status(p,true)?.phase).toBe('riot');
  expect(enable).toHaveBeenLastCalledWith(true,.5);
  city.leave(true);
  city.sync([{...event,phase:'recovery'}],p);
  expect(city.joined).toBe(false);
  expect(city.status(p,true)?.canJoin).toBe(false);
  expect(load).toHaveBeenCalledTimes(1);
  expect(enable).toHaveBeenLastCalledWith(false);
  city.dispose();
});

it('requires a fresh press after care even when held through the ambulance handoff',async()=>{
  const {city}=fixture(), p=at(1);
  city.sync([event],p);
  await flush();
  expect(city.join(event.serial,p,false,.5)).toBe(true);
  const march=city.active!, patient=march.state.session!.field.player;
  const initial=patient.rescue;
  Object.assign(patient,{rescue:{phase:'treatment'}});
  city.filter(intent(true));
  expect(march.hands()).toBeUndefined();
  patient.rescue=initial;
  city.filter(intent(true));
  expect(march.fire).toBe(false);
  city.filter(intent());
  city.filter(intent(true));
  expect(march.fire).toBe(true);
  city.dispose();
});

it('captures a short tap, cancels interrupted gestures and cannot leak fire into Career on exit',async()=>{
  const {city,renderer}=fixture();
  const p={...at(1),health:90,carId:''};
  const sim={player:p,intent:intent(),body:{},access:{},state:{cars:[]},world:{move:vi.fn()}} as unknown as StreetSimulation;
  city.sync([event],p);
  await flush();
  expect(city.join(event.serial,p,false,.5)).toBe(true);
  const m=city.active!;
  const tick=()=>{city.before(p); city.step(sim,1/60,0);};
  tick();
  const ammo=m.state.duel.player.ammo.chalk;
  city.fireEdge('down');
  city.fireEdge('cancel');
  for(let i=0;i<35;i++) tick();
  expect(m.state.duel.player.ammo.chalk).toBe(ammo);
  city.fireEdge('down');
  city.filter(intent());
  for(let i=0;i<35;i++) tick();
  expect(m.state.duel.player.ammo.chalk).toBe(ammo-1);
  city.draw(.01);
  expect(renderer.marchPose).toBeDefined();
  p.carId='career-car';
  tick();
  expect(city.joined).toBe(false);
  expect(renderer.marchPose).toBeUndefined();
  const held=intent(true);
  city.filter(held);
  expect(held.fire).toBe(false);
  city.filter(intent());
  const next=intent(true);
  city.filter(next);
  expect(next.fire).toBe(true);
  expect(p.health).toBe(90);
  city.dispose();
});

it('keeps one physical roster when the calendar changes while the district is unloaded',async()=>{
  const {city}=fixture();
  city.sync([event],at(0));
  await flush();
  const m=city.active!;
  const s=m.state;
  s.trucks[0].energy=0;
  s.duel.van!.charred=true;
  s.duel.drone.replacementsUsed=2;
  s.session!.crowd.agents[0].withdrawn=true;
  s.tour!.contest!.zones[event.district].owner='police';
  city.sync([],{x:9999,z:9999,y:0});
  const next={...event,serial:event.serial+7};
  city.sync([next],at(0));
  await flush();
  expect(city.active).toBe(m);
  expect(city.active!.event.serial).toBe(next.serial);
  expect(m.owner).toBe('');
  expect(s.duel.drone.replacementsUsed).toBe(2);
  expect(s.duel.van!.charred).toBe(true);
  expect(s.session!.crowd.agents[0].withdrawn).toBe(true);
  expect(s.trucks[0].energy).toBe(0);
  city.dispose();
});
