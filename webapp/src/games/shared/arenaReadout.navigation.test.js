import {afterEach, expect, test, vi} from 'vitest';
import * as T from 'three';
import {createArenaReadout, cueReadout, duelReadout, ludoReadout, pokerReadout} from './arenaReadout.js';
import {installTonPlayGramArena} from './tonPlayGramArena.js';

afterEach(() => vi.restoreAllMocks());

test('unchanged scores skip canvas work, changing just the turn refreshes the fourth stripe', () => {
  const ctx = {translate:vi.fn(), fillRect:vi.fn(), fillText:vi.fn(), save(){}, restore(){}};
  const art = new T.CanvasTexture({getContext:()=>ctx});
  const show = createArenaReadout(art);
  const version = art.version;
  for(let i=0;i<120;i++) show('You',0,'Away',3,0);
  expect(art.version).toBe(version+1);
  expect(ctx.translate).toHaveBeenCalledWith(0,384);
  expect(ctx.fillText.mock.calls.map(c=>c[0])).toEqual(['YOU','0','AWAY','3']);
  show('You',0,'Away',3,1);
  expect(art.version).toBe(version+2);
  expect(createArenaReadout(null)).toBeNull();
  art.dispose();
});

test('cue games use local order for either seat and distinguish solo, replay and results', () => {
  const show = vi.fn();
  const frame = {activePlayer:'B',players:{A:{score:13},B:{score:48}}};
  cueReadout(show,frame,'B',true);
  expect(show).toHaveBeenLastCalledWith('YOU',48,'RIVAL',13,0);
  cueReadout(show,frame,'A',false);
  expect(show).toHaveBeenLastCalledWith('YOU','–','RIVAL','PLAY',1);
  cueReadout(show,frame,'A',true,false,true);
  expect(show).toHaveBeenLastCalledWith('MODE','SOLO','SCORE',13);
  cueReadout(show,frame,'A',true,true);
  expect(show.mock.lastCall[2]).toBe('REPLAY');
  frame.winner='A';
  cueReadout(show,frame,'B',true);
  expect(show).toHaveBeenLastCalledWith('YOU',48,'WIN',13,1);
  frame.winner='TIE';
  cueReadout(show,frame,'B',false);
  expect(show).toHaveBeenLastCalledWith('YOU','½','RIVAL','½');
});

test('board winners include player zero and the poker display never inspects private hands', () => {
  const show = vi.fn();
  duelReadout(show,'WHITE','BLACK',1,0);
  expect(show).toHaveBeenLastCalledWith('WHITE','WIN','BLACK','–',0);
  ludoReadout(show,{turn:1,winner:0,progress:[[56,56,56,56],[1,23,4,56]]},56);
  expect(show).toHaveBeenLastCalledWith('WIN',1,'HOME',4,0);
  pokerReadout(show,{stage:'turn',handId:7,get players(){throw Error('private');}});
  expect(show).toHaveBeenLastCalledWith('HAND',7,'STAGE','turn');
});

test('arena refreshes after becoming visible and releases the readout callback on disposal', () => {
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(function(){
    const gradient = ()=>({addColorStop(){}});
    return this.ctx ??= new Proxy({createLinearGradient:gradient,createRadialGradient:gradient},
      {get:(target,k)=>target[k]??(()=>{})});
  });
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera();
  camera.position.set(0,1,1);
  let points=2;
  const readout = vi.fn(show=>show('YOU',points,'RIVAL',1));
  const previous=scene.onBeforeRender;
  const room=installTonPlayGramArena(scene,null,{game:'Live',readout});
  scene.updateMatrixWorld(true);
  camera.updateMatrixWorld();
  const art=scene.getObjectByName('Terrace 1').material.map;
  const draw=()=>scene.onBeforeRender(null,scene,camera);
  const version=art.version;
  draw();
  draw();
  expect(art.version).toBe(version+1);
  room.group.visible=false;
  points++;
  draw();
  expect(art.version).toBe(version+1);
  room.group.visible=true;
  draw();
  expect(art.version).toBe(version+2);
  room.dispose();
  expect(scene.onBeforeRender).toBe(previous);
  expect(readout).toHaveBeenCalledTimes(3);
});
