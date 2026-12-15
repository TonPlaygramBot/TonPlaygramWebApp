import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,test,vi} from 'vitest';
import {PerspectiveCamera} from 'three';
import {RoadTrials} from './roadTrials.mjs';
import {RoadTrialBoard,RoadTrialStatus} from './RoadTrialBoard';
import {RoadTrialMarker} from './RoadTrialMarker';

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
