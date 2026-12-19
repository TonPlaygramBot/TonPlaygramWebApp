import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { begin } from './campaign.mjs';
import { AID_POST } from './aidPost.mjs';
import { toLocal } from './cityWalk.mjs';
import { stepRecovery } from './recovery.mjs';
import { stepTraffic } from './cityTraffic.mjs';
import { walkOut } from './cityTour.mjs';
import { preset } from './session.mjs';
import { LiveHUD, Setup, sessionHUD } from './SessionUI';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

// Follow a moving car using the same relative angle as the on-screen arrow.
function followUntil(s, ready) {
  for (let i = 0; i < 900; i++) {
    const car = sessionHUD(s).traffic;
    if (car && ready(car)) return car;
    if (car) s.session.camera.yaw += car.heading;
    stepTraffic(s, {}, 1/60);
  }
  throw new Error('No matching encounter in 15 seconds');
}

function show(s, stamp) {
  const view = sessionHUD(s);
  act(() => root.render(<LiveHUD view={view} camera={s.session.camera} stamp={stamp} travel={vi.fn()}>
    {view.contact && <div className="rv-contact">Rezisto</div>}
    <div className="rv-controls"><div className="rv-stick" /><button>Sprint</button></div>
  </LiveHUD>));
}

test.each(['free', 'sandbox'])('%s explains automatic walking and keeps directions optional', mode => {
  const config = preset(mode);
  act(() => root.render(<Setup config={config} />));
  expect(host.textContent).toContain('automatikisht');
  expect(host.querySelector('.rv-district-choice')).toBeTruthy();
  const s = begin(0, false, config);
  show(s);
  expect(host.querySelector('.rv-traffic')).toBeNull();
  act(() => host.querySelector('.rv-city-toggle').click());
  expect(host.querySelector('dialog p').textContent).toContain('Për udhëzime');
  expect(host.querySelectorAll('button[data-district]')).toHaveLength(7);
});

test('practice does not advertise travel and entering a street dismisses the Sandbox event menu', () => {
  act(() => root.render(<Setup config={{...preset('sandbox'), practice:'guard'}} />));
  expect(host.textContent).not.toContain('automatikisht');
  expect(host.querySelector('.rv-district-choice')).toBeNull();
  const s = begin(0, false, preset('sandbox'));
  show(s);
  act(() => host.querySelector('.rv-live-tools [aria-expanded]').click());
  expect(host.querySelector('.rv-direct')).toBeTruthy();
  walkOut(s);
  show(s);
  expect(host.querySelector('.rv-direct')).toBeNull();
  expect(host.querySelector('.rv-city-toggle')).toBeTruthy();
});

test('Ngjyros follows the real camera bearing, cooldown and three-colour challenge', () => {
  const s = begin(0, false, preset('free'));
  const stamp = vi.fn(() => stepTraffic(s, {stamp:true}, 1/60));
  walkOut(s, 2);
  const car = followUntil(s, v => v.canStamp);
  const yaw = s.session.camera.yaw + car.heading;
  s.session.camera.yaw = yaw - Math.PI / 2;
  show(s, stamp);
  expect(host.querySelector('.rv-traffic').textContent).toContain('Kthehu nga makina');
  expect(host.querySelector('.rv-traffic-bearing').textContent).toContain(car.distance + ' m');
  expect(host.querySelector('.rv-traffic-bearing svg').style.transform).toBe('rotate(' + sessionHUD(s).traffic.heading + 'rad)');
  expect(host.querySelector('.rv-stamp')).toBeNull();
  s.session.camera.yaw = yaw;
  show(s);
  expect(host.querySelector('.rv-stamp')).toBeNull();
  for (let colours = 1; colours <= 3; colours++) {
    followUntil(s, v => v.canStamp);
    show(s, stamp);
    const button = host.querySelector('.rv-stamp');
    expect(button.getAttribute('aria-keyshortcuts')).toBe('F');
    expect(button.getAttribute('aria-label')).toBe('Ngjyros');
    expect(host.querySelector('.rv-city-join')).toBeTruthy();
    expect(host.querySelector('.rv-city-compass')).toBeTruthy();
    expect(host.querySelector('.rv-stick')).toBeTruthy();
    expect(host.querySelector('.rv-live-hint')).toBeNull();
    act(() => button.click());
    show(s, stamp);
    expect(stamp).toHaveBeenCalledTimes(colours);
    expect(host.querySelectorAll('.rv-traffic-progress i[data-filled=true]')).toHaveLength(colours);
    expect(host.querySelector('.rv-stamp')).toBeNull();
    if (colours < 3) expect(host.querySelector('.rv-traffic').textContent).toContain('Ngjyra u shtua!');
  }
  expect(host.querySelector('.rv-traffic').textContent).toContain('3/3');
  expect(host.querySelector('.rv-traffic').textContent).toContain('Sfida u krye');
  expect(sessionHUD(s).traffic.completed).toBe(1);
  expect(s.boost).toBe(4);
});

test('a patrol has no paint action and an arrest warning takes priority over any car', () => {
  const s = begin(0, false, preset('free'));
  walkOut(s);
  const stamp = vi.fn();
  followUntil(s, car => car.canStamp);
  for (const field of ['risk', 'distress']) {
    s.contact[field] = .3;
    show(s, stamp);
    expect(host.querySelector('.rv-contact')).toBeTruthy();
    expect(host.querySelector('.rv-traffic, .rv-stamp, .rv-city-join')).toBeNull();
    expect(host.querySelector('.rv-stick')).toBeTruthy();
    s.contact[field] = 0;
  }
  const patrol = followUntil(s, car => !car.lancia);
  show(s, stamp);
  expect(host.querySelector('.rv-traffic').textContent).toContain(patrol.title);
  expect(host.querySelector('.rv-traffic-progress, .rv-stamp, .rv-contact')).toBeNull();
});

test('one-tap zoom changes the same lens used by pinch and restores framing', () => {
  const s = begin(0, false, preset('free'));
  const camera = s.session.camera;
  const { yaw, pitch } = camera;
  show(s);
  const aim = host.querySelector('[aria-label="Aim zoom"]');
  act(() => aim.click());
  expect(camera).toMatchObject({ yaw, pitch, zoom:1.6 });
  show(s);
  expect(aim.getAttribute('aria-pressed')).toBe('true');
  camera.zoom = 2;
  act(() => aim.click());
  expect(camera).toMatchObject({ yaw, pitch, zoom:1 });
  walkOut(s);
  show(s);
  expect(host.querySelector('.rv-focus')).toBeNull();
});

test('the street name follows the walking HUD and the event returns on entering the gathering', () => {
  const s = begin(0, false, preset('free'));
  const street = 'Bulevardi Dëshmorët e Kombit';
  const view = sessionHUD(s);
  const render = state => act(() => root.render(<LiveHUD view={state} street={street} camera={s.session.camera} travel={vi.fn()} />));
  walkOut(s);
  render(sessionHUD(s));
  expect(host.querySelector('.rv-live-score strong').textContent).toBe(street);
  render(view);
  expect(host.querySelector('.rv-live-score strong').textContent).toBe(view.event);
});

test('the gathering score shows local dispersal and return counts until Turi walks away',()=>{
  const s=begin(0,false,{...preset('free'),count:60});
  const rhythm=s.session.crowd.rhythm;
  rhythm.phase='spread';
  show(s);
  const label=()=>host.querySelector('.rv-live-score strong').textContent;
  expect(label()).toBe('Shpërndarje');
  Object.assign(rhythm,{phase:'return',returned:16,participants:39});
  show(s);
  expect(label()).toBe('Rigrupim · 16/39');
  walkOut(s);
  show(s);
  expect(label()).not.toContain('Rigrupim');
});

test('the approach cue takes precedence, while the walking HUD links an injured player to first aid',()=>{
  const s=begin(0,false,preset('free'));
  s.duel.player.health=65;
  s.contact.approachId=0;
  show(s);
  expect(host.querySelector('.rv-live-alert').textContent).toBe('FNSH po afrohet');
  walkOut(s);
  show(s);
  expect(host.querySelector('.rv-live-score [role=status]').textContent).toContain('Rinia');
  expect(host.querySelector('.rv-live-alert')).toBeNull();
  expect(host.querySelector('.rv-stick')).toBeTruthy();
});

test('the compact score distinguishes local pressure from district tension and clears on leaving',()=>{
  const s=begin(0,false,preset('free'));
  s.session.camera.kind='first';
  s.session.tension=84;
  const pressure=()=>host.querySelector('[aria-label="Crowd pressure"]');
  show(s);
  expect(pressure()).toBeNull();
  for (const n of [.15,.67,1,.31]) {
    s.session.crowd.metrics.pressure=n;
    show(s);
    expect(pressure()?.getAttribute('aria-valuenow')).toBe(String(Math.round(n*100)));
    expect(host.querySelector('.rv-live-score').textContent).toContain('Tension 84%');
    expect(host.querySelector('.rv-stats-toggle').getAttribute('aria-expanded')).toBe('false');
  }
  act(()=>host.querySelector('.rv-stats-toggle').click());
  expect(host.querySelectorAll('[aria-label="Crowd pressure"]')).toHaveLength(1);
  s.session.camera.kind='spectator';
  show(s);
  expect(pressure()).toBeNull();
  s.session.camera.kind='first';
  walkOut(s);
  show(s);
  expect(pressure()).toBeNull();
});

test('care remains readable alongside a priority alert and follows actual treatment progress',()=>{
  const s=begin(0,false,{...preset('free'),district:2});
  s.session.camera.kind='first';
  s.contact.approachId=0;
  s.duel.player.health=72;
  show(s);
  const care=()=>host.querySelector('.rv-live-score .rv-care');
  expect(host.querySelector('.rv-live-alert').textContent).toContain('po afrohet');
  expect(care()?.textContent).toContain('Rinia');
  const direction=care().querySelector('svg').style.transform;
  s.session.camera.yaw+=Math.PI/2;
  show(s);
  expect(care().querySelector('svg').style.transform).not.toBe(direction);
  s.contact.risk=.3;
  show(s);
  expect(care()).toBeNull();
  s.contact.risk=0;
  walkOut(s);
  Object.assign(s.player,toLocal(2,AID_POST),{vx:0,vz:0});
  stepRecovery(s,1);
  show(s);
  expect(care().textContent).toContain('50%');
  expect(care().getAttribute('aria-live')).toBe('off');
  stepRecovery(s,1);
  show(s);
  expect(care().textContent).toContain('Ndihma u dha');
  expect(care().getAttribute('aria-live')).toBe('polite');
  expect(host.querySelector('.rv-live-alert')).toBeNull();
});

test('the player health readout updates numerically without a live announcement or a camera change', () => {
  const state = begin(0, false, preset('free'));
  state.session.camera.kind = 'first';
  const health = () => host.querySelector('.rv-player-health');
  show(state);
  expect(health().textContent).toContain('100/100');
  state.duel.player.health = 25;
  show(state);
  const meter = health().querySelector('meter');
  expect(meter.value).toBe(25);
  expect(meter.getAttribute('aria-valuetext')).toBe('25 nga 100');
  expect(health().dataset.low).toBe('true');
  expect(health().textContent).toContain('I ulët');
  expect(health().closest('[aria-live]')).toBeNull();
  expect(state.duel.player.health).toBe(25);
  expect(state.session.camera.kind).toBe('first');
  state.session.camera.kind = 'spectator';
  show(state);
  expect(health()).toBeNull();
});

test('walking shows one district prompt; optional counters and energy remain available in details', () => {
  const state = begin(0, false, preset('free'));
  state.session.camera.kind = 'first';
  walkOut(state);
  show(state);
  expect(host.querySelectorAll('.rv-explore-next')).toHaveLength(1);
  expect(host.querySelector('.rv-city-toggle')).toBeTruthy();
  expect(host.querySelector('.rv-walk-pace')).toBeNull();
  expect(host.querySelector('.rv-live-score [aria-label="Rezultati i qytetit"]')).toBeNull();
  act(() => host.querySelector('.rv-stats-toggle').click());
  expect(host.querySelector('.rv-explore-next')).toBeNull();
  expect(host.querySelector('.rv-walk-pace meter')).toBeTruthy();
  expect(host.querySelector('.rv-live-score [aria-label="Rezultati i qytetit"]')).toBeTruthy();
  act(() => host.querySelector('.rv-stats-toggle').click());
  state.stamina = 38;
  show(state);
  expect(host.querySelector('.rv-walk-pace meter').value).toBe(38);
});
