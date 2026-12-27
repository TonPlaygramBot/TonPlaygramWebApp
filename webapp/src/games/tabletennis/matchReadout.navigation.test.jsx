import React,{act} from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { advance, awardPoint, createMatch, setInput } from './engine';
import { pointContext, matchTotals } from './matchReadout';
import { BroadcastScoreboard, MatchReport } from './BroadcastScoreboard';
import TableTennisGame from './Game';
import { detailedLocalAppearances } from './detailedLocalActor.mjs';

const display = vi.hoisted(() => ({ state:null }));
vi.mock('./render', () => ({ TableTennisRenderer:class {
  draw(state) { display.state = state; }
  canOfferDetailedLocalAppearance() { return true; }
  automaticOpponentReady() { return true; }
  appearance(arena, seats, detailed) { display.seats = seats; display.detailed = detailed; }
  hasMountedDetailedOpponent(id) { return this.hasMountedDetailedSeat(1, id); }
  hasMountedDetailedSeat(seat, id) { return display.detailed && display.seats[seat] === id; }
  async rearmRetiredAutomaticOpponent(arena, local, opponent, current) {
    await display.release;
    if (!current()) return false;
    this.appearance(arena, [local, opponent], false);
    return true;
  }
  cheer() {} dispose() {}
  tapPoint() { return { x: 0.25, z: 0.6 }; }
  shotDirection() { return null; }
} }));
vi.mock('./audio', () => ({ TableTennisAudio:class {
  unlock() {} play() {} dispose() {}
} }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root, tick;
beforeEach(() => {
  host=document.createElement('div');
  document.body.append(host);
  root=createRoot(host);
  vi.stubGlobal('requestAnimationFrame', callback => { tick=callback; return 1; });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
});
afterEach(() => {
  act(()=>root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});
function points(state, seat, count) {
  for (let i=0;i<count;i++) {
    if (awardPoint(state.score,seat,state.config.gamesToWin)) {
      state.phase='over';
      state.winner=seat;
    }
  }
}
const render = child => act(async () => root.render(child));
const frame = t => act(async () => tick(t));
const button = label => [...host.querySelectorAll('button')].find(b=>b.textContent===label);

it('follows the actual service sequence through deuce, advantage and a change of ends', () => {
  const state = createMatch({gamesToWin:2});
  expect(pointContext(state,0).serve).toBe('SERVE 1 OF 2');
  points(state,0,1);
  expect(pointContext(state,0).serve).toBe('SERVE 2 OF 2');
  points(state,0,9);
  expect(pointContext(state,0).call).toBe('YOUR GAME POINT');
  points(state,1,10);
  expect(pointContext(state,0)).toMatchObject({call:'DEUCE',serve:'ONE SERVE EACH'});
  points(state,1,1);
  expect(pointContext(state,0).call).toBe('OPPONENT GAME POINT');
  points(state,1,1);
  expect(state.score.endsSwapped).toBe(true);
  points(state,1,10);
  expect(pointContext(state,1)).toMatchObject({call:'YOUR MATCH POINT',game:2});
  points(state,0,10);
  points(state,0,1);
  expect(pointContext(state,1).call).toBe('OPPONENT GAME POINT');
  state.score.expedite=true;
  expect(pointContext(state,0).serve).toContain('EXPEDITE');
});

it('preserves seat identity and counts the final game exactly once', async () => {
  const state=createMatch({gamesToWin:2});
  points(state,0,7); points(state,1,11);
  points(state,0,11); points(state,1,10);
  const players=[{name:'First'},{name:'Second'}];
  await render(<BroadcastScoreboard seat={1} players={players} label="TPG MATCH" state={state}/>);
  expect(host.querySelector('.tt-broadcast-heading').textContent).toContain('YOUR MATCH POINT');
  expect(host.querySelector('.tt-score-row').dataset.seat).toBe('1');
  points(state,1,1);
  expect(matchTotals(state)).toMatchObject({totals:[18,22],partial:false});
  await render(<MatchReport seat={1} state={state}/>);
  expect([...host.querySelectorAll('tbody tr:first-child td')].map(cell=>cell.textContent)).toEqual(['11','0','11','22']);
  expect(host.querySelectorAll('[data-won="true"]')).toHaveLength(3);
});

it('reports a partial game on retirement without awarding it as a win',async()=>{
  const state=createMatch({gamesToWin:3});
  points(state,0,11); points(state,1,7);
  state.phase='over'; state.winner=0;
  expect(pointContext(state,0)).toEqual({call:'',game:2,serve:''});
  await render(<MatchReport seat={0} state={state}/>);
  expect(host.textContent).toContain('Unfinished game');
  expect(host.querySelectorAll('[data-won="true"]')).toHaveLength(1);
  expect(matchTotals(state).totals).toEqual([11,7]);
  expect(state.score.history).toEqual([[11,0]]);
});

it.each(detailedLocalAppearances().map(c => c.id))('hands the one detailed seat to %s across resume without saving it', async id => {
  const saved = localStorage.getItem('tableTennisSelectedHumanCharacter');
  await render(<TableTennisGame launch={{mode:'ai',format:'quick'}} services={{}}/>);
  await frame(220);
  expect(display.seats).toEqual(['turi', expect.stringMatching(/^neutral-detail-/)]);
  await act(async () => host.querySelector('.tt-match-menu').click());
  const players = host.querySelector('[aria-label="Human player"]');
  expect([...players.options].filter(o => o.value.startsWith('neutral-detail-'))).toHaveLength(15);
  let finish;
  display.release = new Promise(resolve => { finish = resolve; });
  await act(async () => {
    players.value = id;
    players.dispatchEvent(new Event('change', { bubbles: true }));
  });
  expect(players.disabled).toBe(true);
  await act(async () => button('RESUME').click());
  await act(async () => { finish(); });
  await frame(440);
  expect(display.seats).toEqual([id, 'athlete-female']);
  expect(display.detailed).toBe(true);
  expect(localStorage.getItem('tableTennisSelectedHumanCharacter')).toBe(saved);
});

it('offers explicit rematch and lobby controls after an exhibition',async()=>{
  const onLobby=vi.fn();
  await render(<TableTennisGame launch={{mode:'ai',format:'quick'}} inline services={{}} onLobby={onLobby}/>);
  await frame(140);
  const court=host.querySelector('.tt-game');
  act(()=>{ court.dispatchEvent(new KeyboardEvent('keydown',{code:'Space',key:' ',bubbles:true})); });
  expect(host.querySelector('.tt-touch-feedback')).not.toBeNull();
  points(display.state,0,11);
  await frame(260);
  expect(host.querySelector('.tt-match-menu')).toBeNull();
  await act(async()=>button('Play again').click());
  await frame(410);
  expect(display.state.score.totalPoints).toBe(0);
  expect(host.querySelector('.tt-touch-feedback')).toBeNull();
  expect(document.activeElement).toBe(court);
  expect(host.querySelector('.tt-match-report')).toBeNull();
  points(display.state,1,11);
  await frame(550);
  await act(async()=>button('Back to lobby').click());
  expect(onLobby).toHaveBeenCalledOnce();
});

it('replaces the online pause sheet with the actual result after the server ends play',async()=>{
  const state=createMatch({gamesToWin:1,ai:false});
  const room={state,seat:1,code:'test',joined:true,peerSeen:Date.now()};
  const services={joinRoom:async()=>room,syncRoom:async()=>room,leaveRoom:vi.fn(async()=>{})};
  const onLobby=vi.fn();
  await render(<TableTennisGame launch={{mode:'online'}} services={services} onLobby={onLobby}/>);
  await frame(180);
  await act(async()=>host.querySelector('.tt-match-menu').click());
  expect(host.textContent).toContain('Leave this match?');
  points(state,1,11);
  await frame(300);
  expect(host.textContent).toContain('You win.');
  expect(button('Play again')).toBeUndefined();
  expect(services.leaveRoom).not.toHaveBeenCalled();
  await act(async()=>button('Back to lobby').click());
  expect(onLobby).toHaveBeenCalledOnce();
});

it('plays a manual return in the local lab, pauses on hide and exits without a career save or network join',async()=>{
  const onLobby=vi.fn();
  const services={startCareer:vi.fn(),finishCareer:vi.fn(),joinRoom:vi.fn()};
  await render(<TableTennisGame launch={{mode:'ai',returns:true}} inline services={services} onLobby={onLobby}/>);
  let now=performance.now()+200;
  const steps=async count=>{
    for(let i=0;i<count;i++) await frame(now+=250);
  };
  await frame(now);
  expect(host.querySelector('.tt-lab-options')).not.toBeNull();
  act(()=>host.querySelector('.tt-lab-options button').click());
  await steps(4);
  const map=()=>host.querySelector('.tt-lab-map');
  expect(map().disabled).toBe(false);
  const time=display.state.time;
  const hidden=vi.spyOn(document,'hidden','get').mockReturnValue(true);
  act(()=>document.dispatchEvent(new Event('visibilitychange')));
  hidden.mockRestore();
  await steps(8);
  expect(display.state.time).toBe(time);
  expect(host.querySelector('.tt-modal').textContent).not.toContain('Automatic hitting');
  act(()=>button('RESUME').click());
  act(()=>map().click());
  await steps(10);
  expect(host.querySelector('.tt-lab-count b').textContent).toBe('1 pts');
  expect(host.querySelector('.tt-lab-tip').textContent).toContain('aim right');
  act(()=>host.querySelector('.tt-match-menu').click());
  act(()=>button('Return to lobby').click());
  expect(onLobby).toHaveBeenCalledOnce();
  for(const spy of Object.values(services))expect(spy).not.toHaveBeenCalled();
});

it('rejoins seat two, queues a touch during the toss and consumes it exactly once', async () => {
  const state = createMatch({ ai: false });
  state.inputs.forEach(i => { i.autoHit = false; });
  setInput(state, 1, { swing: 18 });
  setInput(state, 0, { swing: 8, power: 0.1 });
  advance(state, 1 / 240);
  const room = { state, seat: 1, code: 'test', joined: true, peerSeen: Date.now() };
  const services = {
    joinRoom: async () => room,
    syncRoom: async (_, input) => {
      setInput(state, 1, input);
      return room;
    }
  };
  await render(<TableTennisGame launch={{ mode: 'online' }} services={services} />);
  await frame(160);
  const court = host.querySelector('.tt-game');
  const call = () => host.querySelector('.tt-call').textContent;
  expect(call()).toContain('Tap or swipe to return');
  court.setPointerCapture = vi.fn();
  court.hasPointerCapture = () => true;
  court.releasePointerCapture = vi.fn();
  const pointer = (type) => act(() => {
    const event = new MouseEvent(type, { clientX: 175, clientY: 268, bubbles: true });
    Object.defineProperty(event, 'pointerId', { value: 11 });
    court.dispatchEvent(event);
  });
  pointer('pointerdown');
  pointer('pointercancel');
  await frame(310);
  expect(state.players[1].queuedInput).toBeNull();
  pointer('pointerdown');
  pointer('pointerup');
  await frame(470);
  expect(state.players[1].queuedInput).toMatchObject({
    swing: 19, target: { x: 0.25, z: 0.6 }
  });
  expect(call()).toContain('Return queued');
  expect(court.releasePointerCapture).toHaveBeenCalledWith(11);
  // Do not turn a tap spanning two exchanges into another return.
  pointer('pointerdown');
  for (let i = 0; i < 14; i++) advance(state, 0.1);
  await frame(620);
  expect(call()).not.toContain('Return queued');
  expect(state.rally).toBe(2);
  setInput(state, 0, { swing: 9 });
  for (let i = 0; i < 480 && state.rally === 2; i++) advance(state, 1 / 240);
  expect(state.rally).toBe(3);
  pointer('pointerup');
  await frame(790);
  expect(state.players[1].queuedInput).toBeNull();
  expect(state.inputs[1].swing).toBe(19);
  act(() => { court.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true })); });
  await frame(930);
  expect(state.players[1].queuedInput.swing).toBe(20);
});
