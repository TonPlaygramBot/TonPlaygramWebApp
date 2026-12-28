import {it,expect,vi} from 'vitest';
import * as T from 'three';
import {KartRenderer} from './renderer';
import {RacePresentation} from './RacePresentation';
import {RoadExposure} from '../tirana-environment/RoadExposure';
import {makeTrack,TRACKS,createRacer} from './simulation.mjs';
import {circuitDistance} from './circuitMetrics.mjs';
import {ROAD_SURFACE_Y} from './roadFeel.mjs';

// These layers are already resident on a completed local grid. No city data
// or imported missions are needed to test runner isolation and GPU disposal.
vi.mock('./tiranaScenery',()=>({TiranaScenery:class {}}));
vi.mock('./ActionCareerWorld',()=>({ActionCareerWorld:class {}}));
vi.mock('./freeRoam',()=>({freeRoamWorld:vi.fn()}));

it('reuses the loaded circuit, isolates the grid and releases both meshes before retry and exit',()=>{
  const track=makeTrack(TRACKS[0].id);
  const grid=[createRacer(track,'me','Racer'),createRacer(track,'rival','AI',1,true)];
  const samples=track.points.map((p,index)=>[circuitDistance(track,{...p,index})/30,p.x,p.z,p.yaw,0]);
  const time=track.length/30;
  samples.push([time,...samples[0].slice(1)]);
  const gates=[0,1,2,3,4].map(n=>samples[Math.ceil(n*track.points.length/4)][0]);
  const entry={lap:1,ghost:{version:1,time,samples,sectors:gates.slice(1).map((end,i)=>end-gates[i])}};
  const visuals=new Map(grid.map(r=>[r.id,new T.Group()]));
  const view=Object.assign(Object.create(KartRenderer.prototype),{
    presentation:new RacePresentation(),roadExposure:new RoadExposure(),state:'finished',world:new T.Group(),track,me:'me',racers:grid,time:140,
    visuals,ghostRecorder:{review:[entry]},clearInput:vi.fn(),snapCamera:vi.fn()
  });
  const done=vi.fn();
  view.network=true;
  expect(view.startSectorPractice(entry,1,done)).toBe(false);
  view.network=false;
  expect(view.startSectorPractice({...entry},1,done)).toBe(false);
  expect(view.startSectorPractice(entry,1,done)).toBe(true);
  expect(view.state).toBe('countdown');
  expect(view.racers).toHaveLength(1);
  expect(view.racers[0]).not.toBe(grid[0]);
  expect(visuals.get('rival')?.visible).toBe(false);
  const [arrows,arch]=view.world.children[0].children;
  expect(arrows.geometry.attributes.position.count).toBeGreaterThan(6);
  expect(arrows.geometry.attributes.position.getY(0)).toBeGreaterThan(ROAD_SURFACE_Y);
  const geo=vi.spyOn(arrows.geometry,'dispose');
  const beam=vi.spyOn(arch.children[0].material,'dispose');
  expect(view.startSectorPractice(entry,2,done)).toBe(false);
  const reset=vi.spyOn(view.presentation,'resetWindow');
  view.roadExposure.sample(36,0,1,true);
  view.pause(true);
  expect(reset).toHaveBeenCalledOnce();
  expect(view.roadExposure.flow.value.length()).toBe(0);
  expect(view.startSectorPractice(entry,2,done)).toBe(true);
  expect(geo).toHaveBeenCalledOnce();
  expect(beam).toHaveBeenCalledOnce();
  expect(view.world.children).toHaveLength(1);
  view.endSectorPractice();
  expect(view.world.children).toHaveLength(0);
  expect(view.state).toBe('finished');
  expect(view.time).toBe(140);
  expect(view.racers).toBe(grid);
  expect(visuals.get('rival')?.visible).toBe(true);
  expect(done).not.toHaveBeenCalled();
});
