import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,test,vi} from 'vitest';
import {PerspectiveCamera,Scene} from 'three';
import {RoadTrials} from './roadTrials.mjs';
import {RoadTrialBoard,RoadTrialStatus} from './RoadTrialBoard';
import {RoadTrialMarker} from './RoadTrialMarker';
import {RoadTrialGhost} from './RoadTrialGhost';

const cross=(trials,dt=20)=>trials.tick(dt,{...trials.target,carId:'sedan',speed:5,health:100},100);

test('choose a trial, follow the live splits, inspect the finish and retry against the best lap',()=>{
  globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  const host=document.createElement('div'),root=createRoot(host);
  const trials=new RoadTrials(),review=vi.fn();
  const select=vi.fn(choice=>choice==='cancel'?trials.cancel():choice==='track'||trials.start(choice));
  const journal=()=>act(()=>root.render(<RoadTrialBoard trials={trials} onSelect={select}/>));
  const hud=(driving=true,elapsed=100)=>act(()=>root.render(
    <RoadTrialStatus trials={trials} driving={driving} elapsed={elapsed} onReview={review}/>));
  const click=label=>act(()=>[...host.querySelectorAll('button')].find(b=>b.textContent.includes(label)).click());
  try {
    journal();
    expect(host.querySelector('details').open).toBe(false);
    act(()=>host.querySelector('summary').click());
    click('Clock Tower');
    expect(host.querySelectorAll('.tsc-trial-outline circle')).toHaveLength(4);
    expect(host.textContent).toContain('1,459 m');
    click('Route to start');
    expect(select).toHaveBeenCalledWith('toptani');
    hud(false);
    expect(host.textContent).toContain('Find a vehicle');
    hud();
    expect(host.textContent).toContain('Drive through start');
    cross(trials);
    cross(trials,30.56);
    hud();
    expect(host.textContent).toContain('Gate 2/4');
    expect(host.textContent).toContain('Split 0:30.56');
    journal();
    expect(host.querySelector('li[aria-current=step]').textContent).toContain('Xhorxh');
    click('Follow route');
    expect(select).toHaveBeenCalledWith('track');
    cross(trials);
    cross(trials);
    cross(trials);
    hud();
    expect(host.textContent).toContain('Gold · 1:30.56');
    click('Splits');
    expect(review).toHaveBeenCalledOnce();
    hud(true,111);
    expect(host.childElementCount).toBe(0);
    journal();
    expect(host.querySelector('details').open).toBe(true);
    expect(host.querySelectorAll('li time')).toHaveLength(4);
    click('Race again');
    cross(trials);
    cross(trials,29.56);
    hud();
    expect(host.textContent).toContain('−1.00 s vs best');
    journal();
    click('End trial');
    expect(trials.active).toBeNull();
    expect(trials.records.toptani.runs).toBe(1);
  } finally {
    act(()=>root.unmount());
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  }
});

test('a gate ring follows road slope and scoring radius, hides after cancellation and releases resources',()=>{
  const height=vi.fn((x,z)=>.15*x-.02*z),camera=new PerspectiveCamera();
  const marker=new RoadTrialMarker(height),trials=new RoadTrials();
  trials.start('pyramid');
  const first=trials.target;
  marker.update(trials,camera);
  expect(marker.group.visible).toBe(false);
  expect(height).not.toHaveBeenCalled();
  camera.position.set(first.x,0,first.z-25);
  marker.update(trials,camera);
  expect(marker.group.visible).toBe(true);
  const reads=height.mock.calls.length;
  marker.update(trials,camera);
  expect(height).toHaveBeenCalledTimes(reads);
  const [ring,arrows]=marker.group.children;
  expect(ring.scale.x).toBe(first.radius);
  const positions=ring.geometry.getAttribute('position');
  expect(positions.getY(0)*first.radius).toBeCloseTo(.15*positions.getX(0)*first.radius+.14);
  cross(trials);
  marker.update(trials,camera);
  expect(marker.group.visible).toBe(false);
  camera.position.set(trials.target.x,0,trials.target.z-15);
  marker.update(trials,camera);
  expect(marker.group.position.x).toBe(trials.target.x);
  trials.cancel();
  marker.update(trials,camera);
  expect(marker.group.visible).toBe(false);
  const releases=[ring.geometry,arrows.geometry,ring.material].map(resource=>vi.spyOn(resource,'dispose'));
  marker.dispose();
  for(const dispose of releases)expect(dispose).toHaveBeenCalledOnce();
});

test('session review seeks the recorded line and the ghost switch never starts a route',()=>{
  globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  const host=document.createElement('div'),root=createRoot(host);
  const trials=new RoadTrials();
  trials.start('toptani');
  const {gates}=trials.active.course;
  const driver={...gates[0],carId:'sedan',speed:10,health:100,heading:0};
  trials.tick(.1,driver,0);
  for(let i=0;i<gates.length;i++){
    const a=gates[i],b=gates[(i+1)%gates.length];
    for(let frame=1;frame<=300&&trials.active;frame++){
      driver.x=a.x+(b.x-a.x)*frame/300;
      driver.z=a.z+(b.z-a.z)*frame/300;
      driver.speed=10+i;
      trials.tick(.1,driver,trials.active.time);
    }
  }
  const select=vi.fn(choice=>{if(choice==='ghost')trials.toggleGhost();return true;});
  const journal=()=>act(()=>root.render(<RoadTrialBoard trials={trials} onSelect={select}/>));
  try{
    journal();
    expect(host.querySelector('.tsc-trial-outline polyline')).toBeTruthy();
    const range=host.querySelector('[aria-label="Review session lap"]');
    const marker=host.querySelector('.tsc-trial-outline path[transform]');
    const before=marker.getAttribute('transform');
    act(()=>{
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(range,'0');
      range.dispatchEvent(new Event('input',{bubbles:true}));
    });
    expect(marker.getAttribute('transform')).not.toBe(before);
    expect(range.getAttribute('aria-valuetext')).toBe('0:00.00');
    expect(host.querySelector('output').textContent).toBe('36 km/h');
    const toggle=host.querySelector('[aria-label="Show session ghost"]');
    act(()=>toggle.click());
    journal();
    expect(select).toHaveBeenCalledWith('ghost');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(trials.active).toBeNull();
    act(()=>[...host.querySelectorAll('button')].find(b=>b.textContent.includes('Pyramid')).click());
    expect(host.querySelector('.tsc-trial-ghost')).toBeNull();
  }finally{
    act(()=>root.unmount());
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  }
});

test('the two-part ghost fades clear of driving cameras and disposes its own resources',()=>{
  const ghost=new RoadTrialGhost(),scene=new Scene(),camera=new PerspectiveCamera();
  scene.add(ghost.group);
  const pose=Object.freeze({x:8,z:-24,heading:Math.PI/2,speed:10});
  const player=Object.freeze({x:0,z:0});
  ghost.update(pose,player,camera);
  expect(ghost.group.visible).toBe(true);
  expect(ghost.group.rotation.y).toBeCloseTo(pose.heading);
  expect(ghost.group.position.x).toBe(pose.x);
  expect(ghost.group.children).toHaveLength(2);
  const release=[];
  for(const part of ghost.group.children){
    expect(part.material.depthWrite).toBe(false);
    expect(part.material.depthTest).toBe(true);
    expect(part.material.transparent).toBe(true);
    release.push(vi.spyOn(part.material,'dispose'),vi.spyOn(part.geometry,'dispose'));
  }
  const body=ghost.group.children[0].material,far=body.opacity;
  ghost.update(pose,{...pose,x:pose.x+6},camera);
  expect(body.opacity).toBeLessThan(far);
  ghost.update(pose,pose,camera);
  expect(ghost.group.visible).toBe(false);
  camera.position.copy(ghost.group.position);
  ghost.update(pose,player,camera);
  expect(ghost.group.visible).toBe(false);
  ghost.update(null,player,camera);
  expect(ghost.group.visible).toBe(false);
  ghost.dispose();
  expect(scene.children).toHaveLength(0);
  for(const spy of release)expect(spy).toHaveBeenCalledOnce();
});
