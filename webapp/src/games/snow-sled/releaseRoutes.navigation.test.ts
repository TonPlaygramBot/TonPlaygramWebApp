import {describe,expect,it} from 'vitest';
import {buildRaceCatalog} from '../kartroyale/raceCatalog.mjs';
import {normalizeTrack} from '../kartroyale/trackMigration.mjs';
import {URBAN_RACE_ROUTES} from '../kartroyale/urban-race-routes.mjs';
import {surfaceHeight} from '../kartroyale/racingSurface.mjs';
import {buildSnowSledRoute} from './snowSledRoute.mjs';
import {SNOW_SLED_COURSES,snowSledCourseOptions} from './snowSledCourses';
import {createSnowSledDriver} from './SnowSledDriver';
const catalog=buildRaceCatalog({TRACKS:[],CUPS:[],normalizeTrack},[],[],URBAN_RACE_ROUTES);
describe('Snow Sled on current Tirana maps',()=>{
 for(const course of SNOW_SLED_COURSES) it(`${course.label}: actual road route, both starts, finite finish`,()=>{
  const track=catalog.makeTrack(course.id);
  const route=buildSnowSledRoute(track,(x,z)=>surfaceHeight(track,x,z),{...snowSledCourseOptions(course),humps:true});
  expect(route.length).toBeCloseTo(course.distance,2);
  for(let s=0;s<=route.length;s+=.5){const p=route.sample(s,0);expect([p.x,p.y,p.z,p.width,p.slope].every(Number.isFinite)).toBe(true);expect(p.width).toBeGreaterThan(2.1);}
  for(const elastic of [false,true]){
   const driver=createSnowSledDriver(route);
   let frame=elastic?driver.releaseLaunch():driver.advance(1/60,0,0);
   for(let i=0;i<120*60&&!frame.finished;i++)frame=driver.advance(1/60,0,0);
   expect(frame.finished).toBe(true);expect(frame.distance).toBeCloseTo(route.length,3);expect(frame.elapsed).toBeGreaterThan(0);
  }
 },60000);
});
