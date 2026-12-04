import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD as streets} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../webapp/src/games/kartroyale/racingWorld.mjs';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {TRACKS,makeTrack} from '../webapp/src/games/kartroyale/simulation.mjs';
import {ribbonExclusion,segmentDistance} from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';
import {selectStreetKioskPilot} from '../webapp/src/games/tirana-city-source/streetKioskPilotPlacement.mjs';
import {CLIPPED_WALL_PANELS} from '../webapp/src/games/tirana-environment/clippedPerimeterWallData.mjs';
import {buildWallCells} from '../webapp/src/games/tirana-environment/perimeterWallCore.mjs';

test('both physical kiosk variants and coolers remain clear of all walls and runtime Racing courses',()=>{
  let nearest=Infinity;
  const validate=(world,exclude)=>{
    const walls=[...buildWallCells(CLIPPED_WALL_PANELS,world,exclude,{preclipped:true}).values()].flat();
    for(const variant of ['nena-tereza','myslym-shyri']){
      const site=selectStreetKioskPilot(world,NEIGHBOURHOOD.places,exclude,variant);
      assert.ok(site,variant+' not available');
      for(const [i,q] of [site,site.cabinet].entries())for(const p of walls){
        const d=segmentDistance(q.x,q.z,p.a,p.b)-site.radii[i]-(p.depth+.055)/2;
        assert.ok(d>=0,variant+' overlaps retained wall '+p.id);
        nearest=Math.min(nearest,d);
      }
    }
  };
  validate(streets);
  for(const {id} of TRACKS) validate(racing,ribbonExclusion(makeTrack(id)));
  assert.ok(Number.isFinite(nearest));
  console.log(`Both kiosks; nearest conservative kiosk/cooler-to-wall margin ${nearest.toFixed(3)}m`);
});
