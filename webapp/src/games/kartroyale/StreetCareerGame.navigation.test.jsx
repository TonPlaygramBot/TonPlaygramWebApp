import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, afterEach, it, expect, vi } from 'vitest';
const harness = vi.hoisted(() => ({ game: null, finish: null, frame: null }));
vi.mock('./renderer', () => ({
  KartRenderer: class {
    constructor(_, frame, finish) {
      harness.game = this;
      harness.finish = finish;
      harness.frame = frame;
      this.input = {};
    }
    load = vi.fn(async () => {});
    setKart = vi.fn();
    setColor = vi.fn();
    setCameraMode = vi.fn();
    startStreetCareer = vi.fn();
    enableCareerGhost = vi.fn();
    startSectorPractice = vi.fn(()=>true);
    endSectorPractice = vi.fn();
    equipStreetSupply = vi.fn();
    clearInput = vi.fn(() => (this.input = {}));
    pause = vi.fn();
    showGarage = vi.fn();
    destroy = vi.fn();
  }
}));
vi.mock('./audio', () => ({
  KartAudio: class {
    unlock() {}
    update() {}
    silence() {}
    destroy() {}
    setMuted() {}
  }
}));
import { StreetCareerGame } from './StreetCareerGame';
import { TRACKS } from './simulation.mjs';
import { STREET_CAREER_KEY } from './streetCareer.mjs';
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(async () => {
  localStorage.clear();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root.render(<StreetCareerGame onExit={() => {}} />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});
const button = (text) =>
  [...host.querySelectorAll('button')].find((b) => b.textContent === text);
it('offers every current track, local-only loadout and no free roam', () => {
  expect(host.querySelectorAll('.sc-stages article')).toHaveLength(
    TRACKS.length
  );
  expect(host.textContent).toContain('cannot be withdrawn');
  expect(host.textContent).not.toContain('FREE ROAM');
  expect(
    [...host.querySelectorAll('.sc-stages button')].filter((b) => !b.disabled)
  ).toHaveLength(1);
});
it('persists driver selection and passes it to local career start', async () => {
  const select = host.querySelector('select');
  await act(async () => {
    select.value = 'helmet';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  expect(
    JSON.parse(localStorage.getItem(STREET_CAREER_KEY)).loadout.driver
  ).toBe('helmet');
  await act(async () => button('RACE').click());
  expect(harness.game.startStreetCareer).toHaveBeenCalledWith(
    TRACKS[0].id,
    'pro',
    expect.objectContaining({ driver: 'helmet' })
  );
});
it('pauses on blur and clears held input; leaving race grants no reward', async () => {
  await act(async () => button('RACE').click());
  await act(async () =>
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w' }))
  );
  expect(harness.game.input.throttle).toBe(true);
  await act(async () => window.dispatchEvent(new Event('blur')));
  expect(harness.game.pause).toHaveBeenLastCalledWith(true);
  expect(harness.game.input.throttle).not.toBe(true);
  await act(async () => button('RETURN TO CAREER').click());
  expect(localStorage.getItem(STREET_CAREER_KEY)).toBeNull();
  expect(harness.game.showGarage).toHaveBeenCalled();
});
it('accepts matching finish once and unlocks next stage', async () => {
  await act(async () => button('RACE').click());
  const result = {
    trackId: TRACKS[0].id,
    playerId: 'you',
    racers: [{ id: 'you', finished: true, finishTime: 90, health: 100 }]
  };
  await act(async () => {
    harness.finish(result);
    harness.finish(result);
  });
  expect(JSON.parse(localStorage.getItem(STREET_CAREER_KEY)).xp).toBe(200);
  expect(
    [...host.querySelectorAll('.sc-stages button')].filter((b) => !b.disabled)
  ).toHaveLength(2);
});

const label = (name) => host.querySelector(`button[aria-label="${name}"]`);
const press = async (element) => act(async () => element.click());

it('keeps the career board and settings off the driving view, but shows live progress and controls', async () => {
  expect(host.querySelector('.sc-board')).not.toBeNull();
  await press(button('RACE'));
  expect(host.querySelector('header')).toBeNull();
  expect(host.querySelector('.sc-board')).toBeNull();
  expect(button('CHASE CAMERA')).toBeUndefined();
  expect(button('MUTE')).toBeUndefined();
  expect(host.querySelector('.sc-supplies').hidden).toBe(true);
  expect(host.querySelector('.kart-steering-stick')).not.toBeNull();
  expect(button('GAS').disabled).toBe(false);
  await act(async () => harness.frame({ countdown: 2 }));
  expect(host.querySelector('.sc-hud').textContent).toContain('START 2');
  await act(async () => harness.frame({ lap: 2, position: 3, time: 69.25, health: 67 }));
  expect(host.querySelector('.sc-race-progress strong').textContent).toBe('LAP 2/3 · P3');
  expect(host.querySelector('.sc-race-progress span').textContent).toBe('1:09.25 · 67%');
});

it('opens supplies on demand, preserves item and countdown restrictions, and closes after loading', async () => {
  await press(button('RACE'));
  const supplyPanel = host.querySelector('.sc-supplies');
  const supplies = label('Race supplies');
  await act(async () => harness.frame({ countdown: 2, careerSupplies: { rocket: 2, shield: 0 } }));
  await press(supplies);
  expect(supplies.getAttribute('aria-expanded')).toBe('true');
  expect(supplyPanel.hidden).toBe(false);
  expect(button('LOAD ROCKET · 2').disabled).toBe(true);
  await act(async () => harness.frame({ raceItem: 'boost', careerSupplies: { rocket: 2, shield: 0 } }));
  expect(button('LOAD ROCKET · 2').disabled).toBe(true);
  await act(async () => harness.frame({ careerSupplies: { rocket: 2, shield: 0 } }));
  expect(button('LOAD SHIELD · 0').disabled).toBe(true);
  await press(button('LOAD ROCKET · 2'));
  expect(harness.game.equipStreetSupply).toHaveBeenCalledWith('rocket');
  expect(supplyPanel.hidden).toBe(true);
  expect(supplies.getAttribute('aria-expanded')).toBe('false');
});

it('puts camera, sound, and exit behind pause and resumes with no open supplies', async () => {
  await press(button('RACE'));
  await press(label('Race supplies'));
  await press(label('Pause race'));
  expect(host.querySelector('.sc-supplies').hidden).toBe(true);
  expect(button('GAS').disabled).toBe(true);
  expect(button('EXIT TO GARAGE')).toBeDefined();
  await press(button('CHASE CAMERA'));
  expect(harness.game.setCameraMode).toHaveBeenLastCalledWith('chase');
  await press(button('MUTE'));
  expect(button('UNMUTE')).toBeDefined();
  await press(button('CONTINUE'));
  expect(harness.game.pause).toHaveBeenLastCalledWith(false);
  expect(button('GAS').disabled).toBe(false);
  expect(host.querySelector('.sc-pause')).toBeNull();
  expect(host.querySelector('.sc-supplies').hidden).toBe(true);
});

it('keeps keyboard driving and Escape pause available after using the HUD', async () => {
  await press(button('RACE'));
  const supplies = label('Race supplies');
  supplies.focus();
  await act(async () => supplies.dispatchEvent(new KeyboardEvent('keydown', { key: 'w', bubbles: true })));
  expect(harness.game.input.throttle).toBe(true);
  await act(async () => supplies.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  expect(harness.game.pause).toHaveBeenLastCalledWith(true);
  expect(harness.game.input.throttle).not.toBe(true);
});

it('shows the closest active rival and disables recovery while the kart is unavailable',async()=>{
  await press(host.querySelector('.sc-cta'));
  const update=async(patch={})=>act(async()=>harness.frame({
    time:10,playerId:'you',racers:[{id:'you',...patch}],
    rivals:[{name:'Leader',meters:45,ahead:true},{player:true,meters:0},{name:'Chaser',meters:6,ahead:false}]
  }));
  await update();
  expect(host.querySelector('.sc-drive-line').textContent).toContain('Chaser · 6 m back');
  expect(label('Recover kart').disabled).toBe(false);
  for(const state of [{waterRecovery:1},{disconnected:true},{finished:true},{recoveryAt:9}]){
    await update(state);
    expect(label('Recover kart').disabled).toBe(true);
  }
});

it('browses City Cup, races for a live goal, and resumes the correct independent round', async()=>{
  await press(host.querySelectorAll('.sc-series button')[2]);
  expect(host.querySelectorAll('.sc-stages article')).toHaveLength(6);
  expect(host.querySelector('.sc-selected h2').textContent).toContain('Llagami');
  await press(label('Next circuit'));
  expect(host.querySelector('.sc-cta').disabled).toBe(true);
  await press(label('Previous circuit'));
  harness.game.setDrivingLine=vi.fn();
  harness.game.queueRecovery=vi.fn();
  await press(host.querySelector('.sc-cta'));
  expect(harness.game.startStreetCareer).toHaveBeenCalledWith('cup-llagami','pro',expect.any(Object));
  expect(harness.game.setDrivingLine).toHaveBeenCalledWith('corners');
  await act(async()=>harness.frame({time:1,speed:36,telemetry:{topSpeed:36},playerId:'you',racers:[{id:'you'}]}));
  expect(host.querySelector('.sc-skill').dataset.met).toBe('true');
  expect(host.querySelector('.sc-drive-line').textContent).toContain('130 km/h');
  await press(label('Recover kart'));
  expect(harness.game.queueRecovery).toHaveBeenCalledOnce();
  await press(label('Pause race'));
  await press(button('Full'));
  expect(harness.game.setDrivingLine).toHaveBeenLastCalledWith('full');
  await press(button('RESTART RACE'));
  expect(harness.game.startStreetCareer).toHaveBeenCalledTimes(2);
  expect(localStorage.getItem(STREET_CAREER_KEY)).toBeNull();
  await act(async()=>harness.finish({
    playerId:'you',trackId:'cup-llagami',
    racers:[{id:'you',finished:true,finishTime:76,health:100,telemetry:{topSpeed:36}}]
  }));
  const saved=JSON.parse(localStorage.getItem(STREET_CAREER_KEY));
  expect(saved.completed).toEqual({'cup-llagami':true});
  expect(saved.challenges).toEqual({'cup-llagami':'speed'});
  expect(host.querySelector('.sc-selected h2').textContent).toContain('Babë Rexha');
  expect(host.querySelector('.sc-summary').textContent).toContain('Skill earned');
  await press(button('Retry'));
  expect(harness.game.startStreetCareer).toHaveBeenLastCalledWith('cup-llagami','pro',expect.any(Object));
});

it('unlocks reverse starts per cleared street stage and displays the right map',async()=>{
  const before=host.querySelector('.sc-selected polyline').getAttribute('points');
  await press(host.querySelectorAll('.sc-series button')[1]);
  expect(host.querySelector('.sc-cta').disabled).toBe(true);
  expect(host.querySelector('.sc-selected polyline').getAttribute('points')).not.toEqual(before);
  await press(host.querySelectorAll('.sc-series button')[0]);
  await press(host.querySelector('.sc-cta'));
  await act(async()=>harness.finish({
    playerId:'you',trackId:TRACKS[0].id,
    racers:[{id:'you',finished:true,finishTime:110,health:99}]
  }));
  await press(host.querySelectorAll('.sc-series button')[1]);
  expect(host.querySelector('.sc-cta').disabled).toBe(false);
  await press(host.querySelector('.sc-cta'));
  expect(harness.game.startStreetCareer).toHaveBeenLastCalledWith('return-'+TRACKS[0].id,'pro',expect.any(Object));
});

it('opts into a Career ghost, compares splits, practices a real entry and returns without awarding XP twice',async()=>{
  const toggle=label('Career lap ghost');
  expect(toggle.getAttribute('aria-pressed')).toBe('false');
  await press(toggle);
  expect(toggle.getAttribute('aria-pressed')).toBe('true');
  await press(host.querySelectorAll('.sc-series button')[2]);
  await press(host.querySelector('.sc-cta'));
  expect(harness.game.enableCareerGhost).toHaveBeenCalledOnce();
  expect(host.querySelector('.kart-item')).not.toBeNull();
  await act(async()=>harness.frame({
    lapGhost:true,lapTime:19.5,splitDelta:-.5,telemetry:{valid:true,sectors:[9.5,10]}
  }));
  expect(host.querySelector('.sc-live-lap').textContent).toContain('S2 · −0.50 s');
  await act(async()=>harness.frame({
    lapGhost:true,lapTime:20,splitDelta:-.5,telemetry:{valid:false,sectors:[9.5,10]}
  }));
  expect(host.querySelector('.sc-live-lap').textContent).toContain('Lap invalid');
  const entries=[[7,7,7,7],[6,7.5,6,7]].map((sectors,i)=>{
    const time=sectors.reduce((a,b)=>a+b,0);
    return {lap:i+1,ghost:{version:1,time,sectors,samples:[[0,0,0,0,0],[time,0,0,0,0]]}};
  });
  const result={
    playerId:'you',trackId:'cup-llagami',lapGhost:true,recordedLaps:entries,
    racers:[{id:'you',kartId:'apex',finished:true,finishTime:85,health:100,
      telemetry:{laps:entries.map(e=>({...e.ghost,valid:true}))}}]
  };
  await act(async()=>harness.finish(result));
  expect(host.querySelector('.sc-timing').textContent).toContain('Most time lost in S2');
  const progress=JSON.stringify({...localStorage});
  await press(label('Practise sector 2'));
  expect(harness.game.startSectorPractice).toHaveBeenCalledWith(entries[1],2,expect.any(Function));
  expect(host.querySelector('.kart-item')).toBeNull();
  expect(host.querySelector('.kart-gas')).not.toBeNull();
  expect(label('Race supplies')).toBeNull();
  expect(label('Recover kart')).toBeNull();
  expect(host.querySelector('.sc-hud').textContent).toContain('S2 · RUN 1');
  await act(async()=>harness.game.startSectorPractice.mock.lastCall[2]({
    outcome:'finished',target:7.5,elapsed:7,delta:-.5,clean:true
  }));
  expect(host.querySelector('.rr-practice-report').textContent).toContain('Ghost beaten');
  await press(host.querySelector('.rr-practice-report .kr-start'));
  expect(host.querySelector('.sc-hud').textContent).toContain('S2 · RUN 2');
  await press(label('Pause race'));
  expect(button('RESTART RACE')).toBeUndefined();
  await press(button('BACK TO RESULTS'));
  expect(harness.game.endSectorPractice).toHaveBeenCalledOnce();
  expect(host.querySelector('.sc-timing')).not.toBeNull();
  expect(host.querySelector('.sc-selected').textContent).toContain('Babë Rexha');
  await press(button('Retry'));
  expect(harness.game.startStreetCareer).toHaveBeenLastCalledWith('cup-llagami','pro',expect.any(Object));
  expect(JSON.stringify({...localStorage})).toBe(progress);
});

it('waits for the player, not the race leader, to cross the first timing line',async()=>{
  await press(label('Career lap ghost'));
  await press(host.querySelector('.sc-cta'));
  const frame={lapGhost:true,lap:1,playerId:'you',time:3.4,lapTime:3.4,
    racers:[{id:'leader',lap:1},{id:'you',lap:0}]};
  await act(async()=>harness.frame(frame));
  const clock=()=>host.querySelector('.sc-live-lap').textContent;
  expect(clock()).toContain('Cross start line');
  expect(clock()).not.toContain('0:03.40');
  await act(async()=>harness.frame({...frame,lapTime:.07,racers:[{id:'you',lap:1}]}));
  expect(clock()).toContain('0:00.07');
  expect(clock()).toContain('Recording');
});

it('opens Career replay on the comparison and sector shown in the debrief',async()=>{
  await press(label('Career lap ghost'));
  await press(host.querySelector('.sc-cta'));
  // Lap 1 is slowest, but quicker through S1. The real runner-up is lap 3
  // and on that lap the only dropped time is in S2.
  const entries=[[5,9,9,9],[6,7,6,7],[7,6,7,7]].map((sectors,i)=>{
    const time=sectors.reduce((a,b)=>a+b,0);
    return {lap:i+1,ghost:{version:1,time,sectors,samples:[[0,0,0,0,0],[time,5,3,0,0]]}};
  });
  await act(async()=>harness.finish({
    playerId:'you',trackId:TRACKS[0].id,lapGhost:true,recordedLaps:entries,
    racers:[{id:'you',kartId:'apex',finished:true,finishTime:88,health:100,
      telemetry:{laps:entries.map(e=>({...e.ghost,valid:true}))}}]
  }));
  expect(host.querySelector('.sc-timing').textContent).toContain('VS LAP 3');
  expect(host.querySelector('.sc-timing').textContent).toContain('Most time lost in S2');
  const dialog=HTMLDialogElement.prototype;
  const {showModal,close}=dialog;
  dialog.showModal=function(){this.open=true;};
  dialog.close=function(){this.open=false;};
  try{
    await press(host.querySelector('.rr-open-replay'));
    expect(host.querySelector('select[aria-label="Selected lap"]').value).toBe('2');
    expect(host.querySelector('select[aria-label="Comparison lap"]').value).toBe('3');
    const drive=host.querySelector('.rr-practice-start');
    expect(drive.textContent).toContain('Drive S2');
    harness.game.startSectorPractice.mockReturnValueOnce(false);
    await press(drive);
    expect(host.querySelector('dialog [role=alert]')).toBeTruthy();
    await press(host.querySelectorAll('.rr-trace-splits button')[4]);
    expect(host.querySelector('dialog [role=alert]')).toBeNull();
    await press(drive);
    expect(harness.game.startSectorPractice).toHaveBeenLastCalledWith(entries[1],4,expect.any(Function));
    expect(host.querySelector('.sc-hud').textContent).toContain('S4 · RUN 1');
  }finally{
    if(host.querySelector('dialog'))await press(label('Close lap replay'));
    dialog.showModal=showModal;dialog.close=close;
  }
});

it('turns a complete ribbon attempt into an equippable paint and a one-tap follow-up race', async()=>{
  await press(host.querySelector('.sc-cta'));
  const live={lap:3,position:3,time:76,health:89.9,telemetry:{topSpeed:36}};
  await act(async()=>harness.frame(live));
  expect(host.querySelector('.sc-ribbon-meter').dataset.met).toBe('false');
  expect(host.querySelector('.sc-race-progress abbr').textContent).toBe('89%');
  await act(async()=>harness.frame({...live,health:90}));
  expect(host.querySelector('.sc-ribbon-meter').dataset.met).toBe('true');
  const result={playerId:'you',trackId:TRACKS[0].id,racers:[
    {id:'you',finished:true,finishTime:88,health:90,telemetry:live.telemetry}
  ]};
  await act(async()=>harness.finish(result));
  const read=()=>JSON.parse(localStorage.getItem(STREET_CAREER_KEY));
  expect(read().xp).toBe(250);
  expect(host.querySelector('.sc-summary').textContent).toContain('Ribbon earned');
  await press(host.querySelector('.sc-paint-award'));
  expect(read().loadout.paint).toBe('#ff651d');
  expect(host.querySelector('.sc-paint-award').disabled).toBe(true);
  await press(host.querySelector('.sc-next-stage'));
  expect(harness.game.setColor).toHaveBeenLastCalledWith('#ff651d');
  expect(harness.game.startStreetCareer).toHaveBeenLastCalledWith(
    TRACKS[1].id,'pro',expect.objectContaining({paint:'#ff651d'})
  );
  // A late callback from the previous track must not end the new race.
  await act(async()=>harness.finish(result));
  expect(host.querySelector('.sc-hud')).not.toBeNull();
});

it('returns to the next unlocked City Cup race on remount',async()=>{
  await press(host.querySelectorAll('.sc-series button')[2]);
  await press(host.querySelector('.sc-cta'));
  await act(async()=>harness.finish({
    trackId:'cup-llagami',playerId:'you',
    racers:[{id:'you',finished:true,finishTime:100,health:70}]
  }));
  await act(async()=>root.render(<StreetCareerGame key="again" onExit={()=>{}}/>));
  expect(host.querySelector('.sc-selected h2').textContent).toContain('Babë Rexha');
  expect(host.querySelector('.sc-cta').disabled).toBe(false);
  expect(host.querySelector('.sc-summary')).toBeNull();
});

it('offers the shared steering preferences during pause and releases held keys', async()=>{
  await press(host.querySelector('.sc-cta'));
  await act(async()=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'a'})));
  expect(harness.game.input.steer).toBe(-1);
  await press(label('Pause race'));
  await press(host.querySelector('[role=switch][aria-label="Gas with steering"]'));
  await press(button('CONTINUE'));
  expect(harness.game.input.steer).not.toBe(-1);
  await press(label('Pause race'));
  expect(host.querySelector('[role=switch][aria-label="Gas with steering"]').checked).toBe(true);
});
