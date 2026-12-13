import {expect,it} from 'vitest';
import {defaultPair,replayPose,replayScene,replaySpan} from './replayCurves';
import type {GhostLap} from './ghostLap.mjs';
const line=(time:number):GhostLap=>({
  version:1,time,sectors:Array(4).fill(time/4),
  samples:[[0,10,0,0,0],[time,10,100,0,0]]
});

it('restarts each lap at its own split and parks the faster kart at the exit',()=>{
  const a={lap:1,ghost:line(10)},b={lap:2,ghost:line(8)};
  const prior={lap:0,ghost:line(11)};
  expect(defaultPair([a,b])).toEqual([b,a]);
  expect(defaultPair([prior,a,b])).toEqual([b,prior]);
  expect(defaultPair([a])).toEqual([a,undefined]);
  const {duration,series}=replayScene([a,b],3);
  expect(duration).toBe(2.5);
  expect(series[0].start).toBe(5);
  expect(series[1].start).toBe(4);
  expect(series[0].frame(0).z).toBe(series[1].frame(0).z);
  expect(series[0].frame(1).z).toBe(60);
  expect(series[1].frame(1).z).toBe(62.5);
  expect(series[1].frame(2.25)).toMatchObject({time:6,z:75,done:true});
  expect(series[0].frame(2.25).done).toBe(false);
  expect(series[0].frame(duration).z).toBe(75);
});

it('interpolates independent of playback speed and bounds graph detail during long stops',()=>{
  const ghost=line(10);
  expect(replayPose(ghost,0,10,1).speed).toBeCloseTo(36,8);
  expect(replayPose(ghost,0,10,10).speed).toBeCloseTo(36,8);
  expect(replaySpan(ghost,4).end).toBe(ghost.time);
  const stopped=line(1499);
  stopped.samples[1][2]=0;
  const {series}=replayScene([{lap:1,ghost:stopped}],0);
  expect(series[0].line.split(' ')).toHaveLength(1001);
  expect(series[0].speeds).not.toMatch(/NaN|Infinity/);
  expect(series[0].frame(237)).toMatchObject({x:152,y:92,speed:0});
});
