import React, {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {KartControls} from './KartControls';
import {SteeringSetup} from './SteeringSetup';
import {createHeldRaceInput,readSteeringGas,saveSteeringGas,steeringStickInput} from './heldRaceInput.mjs';

let host,root,input;
beforeEach(()=>{
  globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  host=document.createElement('div');
  document.body.appendChild(host);
  root=createRoot(host);
  input=createHeldRaceInput();
});
afterEach(()=>{
  act(()=>root.unmount());
  host.remove();
  vi.restoreAllMocks();
  localStorage.removeItem('racingRoyal.steeringGas');
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});
function mount(props={}){
  act(()=>root.render(<KartControls hold={input.hold} release={input.release} boost={75} {...props}/>));
}
function evt(el,type,id,clientX=75,clientY=50){
  const event=new MouseEvent(type,{bubbles:true,cancelable:true,clientX,clientY});
  Object.defineProperties(event,{pointerId:{value:id},pointerType:{value:'touch'}});
  act(()=>el.dispatchEvent(event));
}
it('keeps the original thumb controls and moves only the center brake',()=>{
  mount({raceItem:'rocket',raceItemCues:{incoming:'rocket'}});
  expect([...host.querySelectorAll('.kart-pedal-controls button')].map(b=>b.textContent)).toEqual(['DRIFT','GAS']);
  expect(host.querySelector('.kart-brake').parentElement.classList).toContain('kart-controls');
  expect(host.querySelector('.kart-brake').classList).toContain('kart-center-control');
  expect(host.querySelector('.kart-boost').parentElement.classList).toContain('kart-right-controls');
  expect(host.querySelector('.kart-item b').textContent).toBe('SHOOT');
  expect(host.querySelector('.kart-item-warning').textContent).toContain('INCOMING ROCKET');
  mount({reversing:true});
  expect(host.querySelector('.kart-brake').textContent).toBe('REV');
});
it('holds steering, throttle and drift independently, and clears pedals on cancel or disable',()=>{
  mount();
  const pick=name=>host.querySelector('.kart-'+name);
  for(const name of ['steering-stick','gas','drift','brake'])pick(name).setPointerCapture=vi.fn();
  vi.spyOn(pick('steering-stick'),'getBoundingClientRect').mockReturnValue({left:0,top:0,width:100,height:100});
  evt(pick('steering-stick'),'pointerdown',1);
  evt(pick('gas'),'pointerdown',2);
  evt(pick('drift'),'pointerdown',3);
  expect(input.read()).toMatchObject({throttle:true,drift:true});
  expect(input.read().steer).toBeGreaterThan(.2);
  evt(pick('drift'),'pointercancel',3);
  expect(input.read()).toMatchObject({throttle:true,drift:false});
  evt(pick('gas'),'pointerup',2);
  expect(input.read().throttle).toBe(false);
  evt(pick('brake'),'pointerdown',4);
  expect(input.read().brake).toBe(true);
  mount({disabled:true});
  expect(input.read()).toMatchObject({steer:0,brake:false,throttle:false,drift:false});
});

it('preserves full steering through a two-thumb drift and boost without flickering at release',()=>{
  mount();
  const stick=host.querySelector('.kart-steering-stick'),gas=host.querySelector('.kart-gas');
  for(const el of [stick,gas])el.setPointerCapture=vi.fn();
  vi.spyOn(stick,'getBoundingClientRect').mockReturnValue({left:0,top:0,width:100,height:100});
  evt(stick,'pointerdown',1,95,50);
  evt(gas,'pointerdown',2);
  evt(stick,'pointermove',1,95,-12);
  evt(gas,'pointermove',2,75,14);
  expect(input.read()).toMatchObject({steer:1,drift:true,throttle:true,boost:true});
  evt(stick,'pointermove',1,5,30);
  evt(gas,'pointermove',2,75,28);
  expect(input.read()).toMatchObject({steer:-1,drift:true,throttle:true,boost:true});
  evt(stick,'pointermove',1,5,43);
  evt(gas,'pointermove',2,75,42);
  expect(input.read()).toMatchObject({steer:-1,drift:false,throttle:true,boost:false});
  evt(stick,'lostpointercapture',1);
  evt(gas,'pointercancel',2);
  expect(input.read()).toMatchObject({steer:0,drift:false,throttle:false,boost:false});
});

function pedalLayout(width=390){
  const button=name=>host.querySelector('.kart-'+name);
  const gas=button('gas'),brake=button('brake'),stick=button('steering-stick'),pad=Math.round(width*.15);
  const rect=(left,size)=>({left,top:660,width:size,right:left+size,height:64,bottom:724});
  const brakeBox=rect(width-22-pad*3,pad),gasBox=rect(width-10-pad,pad);
  for(const el of [stick,gas,brake,button('drift')])el.setPointerCapture=vi.fn();
  vi.spyOn(gas,'getBoundingClientRect').mockReturnValue(gasBox);
  vi.spyOn(brake,'getBoundingClientRect').mockReturnValue(brakeBox);
  vi.spyOn(stick,'getBoundingClientRect').mockReturnValue({left:0,top:624,width:100,height:100});
  return {stick,gas,brake,xGas:gasBox.left+pad/2,xBrake:brakeBox.left+pad/2,
    xCoast:(gasBox.left+brakeBox.right)/2,gasBox,brakeBox};
}

it.each([360,390,430])('slides one captured thumb through gas, boost, coast and brake at %ipx',width=>{
  mount();
  const {stick,gas,brake,xGas,xBrake,xCoast}=pedalLayout(width);
  evt(stick,'pointerdown',1,95,640);
  evt(gas,'pointerdown',2,xGas,692);
  evt(gas,'pointermove',2,xGas,647);
  expect(input.read()).toMatchObject({steer:1,drift:true,throttle:true,boost:true,brake:false});
  evt(gas,'pointermove',2,xCoast,692);
  expect(input.read()).toMatchObject({steer:1,drift:true,throttle:false,boost:false,brake:false});
  evt(gas,'pointermove',2,xBrake,692);
  expect(input.read()).toMatchObject({steer:1,drift:true,throttle:false,brake:true,boost:false});
  expect(brake.classList).toContain('is-active');
  expect(gas.classList).not.toContain('is-active');
  evt(gas,'pointermove',2,xGas,692);
  expect(input.read()).toMatchObject({steer:1,drift:true,throttle:true,brake:false,boost:false});
  evt(gas,'pointercancel',2);
  expect(input.read()).toMatchObject({steer:1,drift:true,throttle:false,brake:false,boost:false});
});

it('keeps a small dead band between pedals, releases boost and preserves independent keyboard and drift holds',()=>{
  mount();
  const {brake,gasBox,brakeBox,xGas,xBrake,xCoast}=pedalLayout();
  const drift=host.querySelector('.kart-drift');
  input.hold('key:ArrowLeft','steer',-1);
  evt(drift,'pointerdown',7);
  evt(brake,'pointerdown',8,xBrake,696);
  evt(brake,'pointermove',8,brakeBox.right+3,696);
  expect(input.read()).toMatchObject({steer:-1,drift:true,brake:true});
  evt(brake,'pointermove',8,xCoast,696);
  expect(host.querySelector('.kart-controls').dataset.pedal).toBe('coast');
  evt(brake,'pointermove',8,gasBox.left-1,696);
  expect(input.read()).toMatchObject({steer:-1,drift:true,brake:false,throttle:false});
  evt(brake,'pointermove',8,xGas,692);
  evt(brake,'pointermove',8,xGas,648);
  expect(input.read()).toMatchObject({throttle:true,brake:false,boost:true});
  evt(brake,'pointermove',8,xBrake,692);
  expect(input.read()).toMatchObject({throttle:false,brake:true,boost:false});
  input.hold('key:ArrowUp','throttle',true);
  evt(brake,'lostpointercapture',8);
  expect(input.read()).toMatchObject({steer:-1,drift:true,brake:false,throttle:true});
  expect(host.querySelector('.kart-pedal-track')).toBeNull();
});

it('clears every contact on pause, orientation changes and page suspension, ignoring stale moves',()=>{
  mount();
  const {stick,gas,xGas,xBrake}=pedalLayout();
  for(const reset of ['pagehide','orientationchange','pause']){
    evt(stick,'pointerdown',31,10,640);
    evt(gas,'pointerdown',32,xGas,682);
    evt(gas,'pointermove',32,xBrake,682);
    expect(input.read()).toMatchObject({steer:-1,drift:true,brake:true});
    if(reset==='pause'){mount({disabled:true});mount();}
    else act(()=>window.dispatchEvent(new Event(reset)));
    evt(gas,'pointermove',32,xGas,616);
    expect(input.read()).toMatchObject({throttle:false,steer:0,brake:false,drift:false,boost:false});
    expect(host.querySelector('.kart-pedal-track')).toBeNull();
  }
});

it('removes the unused pickup button and its held input while preserving an active pedal',()=>{
  mount({raceItem:'boost'});
  const {gas,xGas}=pedalLayout();
  const item=host.querySelector('.kart-item');
  item.setPointerCapture=vi.fn();
  evt(item,'pointerdown',1);
  evt(gas,'pointerdown',2,xGas,682);
  expect(input.read()).toMatchObject({useItem:true,throttle:true});
  mount({raceItem:'boost',showPickups:false});
  expect(host.querySelector('.kart-item')).toBeNull();
  expect(input.read()).toMatchObject({useItem:false,throttle:true});
  evt(gas,'pointerup',2,xGas,682);
  expect(input.read().throttle).toBe(false);
});

it('brakes to a stop, engages reverse, and drives forward again with one continuous touch',async()=>{
  const {createRacer,stepRacer,STEP}=await import('./legacySimulation.mjs');
  const {createDrivingWorld}=await import('./freeRoamCore.mjs');
  const track={topology:'open',width:10,length:200,points:[{x:0,z:0},{x:0,z:200}]};
  const world=createDrivingWorld({bounds:[-15,-50,15,250],buildings:[],roads:[{a:[0,0],b:[0,200],w:10}]});
  const racer=createRacer(track,'you','Turi',0,false,{x:0,z:0,yaw:0,index:0});
  let tick=0;
  const advance=n=>{
    for(let i=0;i<n;i++)stepRacer(racer,input.read(),track,STEP,++tick*STEP,'pro',world,true);
    return racer.speed;
  };
  mount({showPickups:false});
  const {gas,xGas,xBrake,xCoast}=pedalLayout();
  evt(gas,'pointerdown',5,xGas,692);
  const moving=advance(80);
  expect(moving).toBeGreaterThan(15);
  evt(gas,'pointermove',5,xCoast,692);
  const coasting=advance(8);
  expect(coasting).toBeLessThan(moving);
  expect(racer.braking).toBe(false);
  evt(gas,'pointermove',5,xBrake,692);
  expect(advance(12)).toBeLessThan(coasting-4);
  expect(racer.braking).toBe(true);
  expect(advance(96)).toBeLessThan(0);
  expect(racer.reversing).toBe(true);
  evt(gas,'pointermove',5,xGas,692);
  expect(advance(36)).toBeGreaterThan(0);
  expect(racer.reversing).toBe(false);
  evt(gas,'pointerup',5,xGas,692);
  expect(input.read()).toMatchObject({throttle:false,brake:false,boost:false});
});

it('changes only touch response, resets captured aim, and keeps full travel in every preset',()=>{
  mount({steeringProfile:'precision'});
  const stick=host.querySelector('.kart-steering-stick');
  stick.setPointerCapture=vi.fn();
  vi.spyOn(stick,'getBoundingClientRect').mockReturnValue({left:0,top:0,width:100,height:100});
  evt(stick,'pointerdown',1,66,50);
  const precision=input.read().steer;
  expect(precision).toBeGreaterThan(0);
  mount({steeringProfile:'quick'});
  expect(input.read().steer).toBe(0);
  evt(stick,'pointermove',1,95,50);
  expect(input.read().steer).toBe(0);
  evt(stick,'pointerdown',2,66,50);
  expect(input.read().steer).toBeGreaterThan(precision);
  evt(stick,'pointermove',2,95,-10);
  expect(input.read()).toMatchObject({steer:1,drift:true});
  evt(stick,'pointercancel',2);
  expect(input.read()).toMatchObject({steer:0,drift:false});
});

it('opts into gas with steering from pause and preserves it when re-opening the settings',()=>{
  const render=paused=>act(()=>root.render(<>
    <KartControls disabled={paused} hold={input.hold} release={input.release} boost={40}/>
    {paused&&<SteeringSetup mode="balanced" select={()=>{}}/>}
  </>));
  render(false);
  expect(readSteeringGas()).toBe(false);
  render(true);
  act(()=>host.querySelector('[role=switch]').click());
  expect(readSteeringGas()).toBe(true);
  render(false);
  const {stick}=pedalLayout();
  expect(input.read().throttle).toBe(false);
  evt(stick,'pointerdown',11,50,674);
  expect(input.read()).toMatchObject({throttle:true,steer:0});
  render(true);
  expect(input.read().throttle).toBe(false);
  expect(host.querySelector('[role=switch]').checked).toBe(true);
  act(()=>host.querySelector('[role=switch]').click());
  render(false);
  evt(stick,'pointerdown',12,50,674);
  expect(input.read().throttle).toBe(false);
});

it('supports a one-thumb corner with coasting, a drift and a pickup without a stuck pedal',()=>{
  saveSteeringGas(true);
  mount({raceItem:'rocket'});
  const {stick}=pedalLayout();
  const pickup=host.querySelector('.kart-item');
  pickup.setPointerCapture=vi.fn();
  evt(stick,'pointerdown',1,90,674);
  expect(stick.style.getPropertyValue('--rack-angle')).toBe('66deg');
  evt(pickup,'pointerdown',2);
  expect(input.read()).toMatchObject({useItem:true,steer:1,throttle:true});
  evt(pickup,'pointerup',2);
  evt(stick,'pointermove',1,90,706);
  expect(input.read()).toMatchObject({useItem:false,steer:1,throttle:false});
  expect(host.querySelector('.kart-controls').dataset.pedal).toBe('coast');
  evt(stick,'pointermove',1,90,693);
  expect(input.read().throttle).toBe(false);
  evt(stick,'pointermove',1,90,640);
  expect(input.read()).toMatchObject({steer:1,throttle:true,drift:true});
  evt(stick,'pointerup',1);
  expect(input.read()).toMatchObject({steer:0,throttle:false,drift:false});
  expect(stick.style.getPropertyValue('--rack-angle')).toBe('');
});

it('gives pedals and keyboard priority over gas assist and never launches after cancellation or reverse',()=>{
  saveSteeringGas(true);
  mount();
  const {stick,gas,brake,xGas,xBrake,xCoast}=pedalLayout();
  evt(stick,'pointerdown',1,90,674);
  input.hold('key:down','brake',true);
  expect(input.read()).toMatchObject({brake:true,throttle:false});
  input.release('key:down');
  evt(gas,'pointerdown',2,xGas,692);
  evt(gas,'pointermove',2,xCoast,692);
  expect(input.read().throttle).toBe(false);
  evt(gas,'pointermove',2,xBrake,692);
  expect(input.read()).toMatchObject({throttle:false,brake:true});
  evt(gas,'pointerup',2);
  expect(input.read()).toMatchObject({throttle:true,brake:false});
  evt(brake,'pointerdown',3,xBrake,692);
  evt(brake,'pointercancel',3);
  evt(stick,'pointermove',1,70,674);
  expect(input.read()).toMatchObject({throttle:false,brake:false});
  evt(stick,'pointerup',1);
  evt(stick,'pointerdown',4,90,674);
  evt(brake,'pointerdown',5,xBrake,692);
  mount({reversing:true});
  evt(brake,'pointerup',5);
  evt(stick,'pointermove',4,90,674);
  expect(input.read()).toMatchObject({throttle:false,brake:false});
  evt(stick,'pointerup',4);
  mount();
  evt(stick,'pointerdown',6,90,674);
  input.hold('key:r','reverse',true);
  mount({reversing:true});
  input.release('key:r');
  expect(input.read()).toMatchObject({throttle:false,reverse:false,steer:1});
});

it('drops assisted acceleration on lost capture, page hide and pause without consuming manual gas',()=>{
  saveSteeringGas(true);
  mount();
  const {stick,gas,xGas}=pedalLayout();
  evt(stick,'pointerdown',1,50,674);
  evt(gas,'pointerdown',2,xGas,692);
  evt(stick,'lostpointercapture',1);
  expect(input.read().throttle).toBe(true);
  evt(gas,'pointerup',2);
  expect(input.read().throttle).toBe(false);
  for(const type of ['lostpointercapture','pointercancel','pagehide','pause']){
    evt(stick,'pointerdown',3,90,674);
    expect(input.read().throttle).toBe(true);
    if(type==='pause'){mount({disabled:true});mount();}
    else if(type==='pagehide')act(()=>window.dispatchEvent(new Event(type)));
    else evt(stick,type,3);
    evt(stick,'pointermove',3,90,674);
    expect(input.read()).toMatchObject({throttle:false,steer:0});
  }
});

it('softens small corrections, preserves quick steering and blends back to full lock',()=>{
  for(const sign of [-1,1]){
    const travel=.24;
    const sample=steeringStickInput(sign*(.08+.92*travel));
    expect(Math.abs(sample)).toBeLessThan(travel**1.25);
    expect(steeringStickInput(sign*(.055+.945*travel),'quick')).toBeCloseTo(sign*travel);
    expect(steeringStickInput(sign*(.08+.92*.8))).toBeCloseTo(sign*.8**1.25);
    for(const profile of ['balanced','precision','quick']){
      let previous=0;
      for(let i=0;i<=100;i++){
        const response=steeringStickInput(sign*i/100,profile);
        expect(sign*response).toBeGreaterThanOrEqual(previous);
        previous=sign*response;
      }
      expect(previous).toBe(1);
    }
  }
});

it('Rocket Rush isolates rear fire from a held pedal and distinguishes aiming from incoming shots',()=>{
  const rush={hits:1,ready:true,reload:0,recharge:0};
  const hold=vi.fn(input.hold);
  mount({rush,hold,raceItemCues:{aim:'front',rearClear:true}});
  const back=host.querySelector('[aria-label="Shoot rear rocket"]');
  const gas=host.querySelector('.kart-gas');
  const strip=()=>host.querySelector('.kart-rush span').textContent;
  expect(strip()).toBe('FRONT · AIMING');
  expect(back.dataset.lined).toBe('true');
  for(const btn of [back,gas])btn.setPointerCapture=vi.fn();
  evt(gas,'pointerdown',1);
  evt(back,'pointerdown',2);
  evt(back,'pointercancel',2);
  expect(hold).toHaveBeenCalledWith('control:2','shootBack',true);
  expect(input.read().throttle).toBe(true);
  evt(gas,'pointerup',1);
  mount({rush:{...rush,ready:false,reload:2},raceItemCues:{incoming:'rocket',side:'rear'}});
  expect(strip()).toBe('REAR · SHIELD');
  expect(back.disabled).toBe(true);
  expect(host.querySelector('[aria-label="Shoot rocket"]').disabled).toBe(true);
  mount({rush:{...rush,chase:1.72}});
  expect(strip()).toBe('PASS · 1.7s');
  mount({rush:{...rush,cue:'pass'}});
  expect(strip()).toBe('PASS · TURBO');
  mount();
  expect(host.querySelector('.kart-rush')).toBeNull();
});
