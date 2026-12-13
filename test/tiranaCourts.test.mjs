import {test} from 'node:test';
import assert from 'node:assert/strict';
import {COURTS} from '../webapp/src/games/tirana-environment/courtSites.mjs';
import {OUTLINES} from '../webapp/scripts/tirana-court-outlines.mjs';
import {inside} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';

test('every fitted pitch stays within its own source way and keeps its sport and surface',()=>{
  const source=new Map(OUTLINES.map(([id,...record])=>[id,record]));
  assert.equal(source.size,227);
  assert.equal(COURTS.length,198);
  assert.equal(new Set(COURTS.map(c=>c.way)).size,COURTS.length);
  const quadrants=new Set();
  for(const {x,z,w,d,yaw,way,sport,surface} of COURTS){
    const [activity,finish,ring]=source.get(way);
    assert.equal(sport,activity);
    assert.equal(surface,finish);
    assert.ok(w>=7&&d>=13&&d>=w);
    quadrants.add(Math.sign(x)+':'+Math.sign(z));
    for(let n=-10;n<=10;n++)for(const sign of [-1,1]){
      for(const [u,v] of [[w*n/20,d*sign/2],[w*sign/2,d*n/20]]){
        assert.ok(inside(x+u*Math.cos(yaw)+v*Math.sin(yaw),z-u*Math.sin(yaw)+v*Math.cos(yaw),ring),String(way));
      }
    }
  }
  assert.equal(quadrants.size,4);
});

test('projected bounds are separated even where the source has adjacent shared yards',()=>{
  for(const [i,a] of COURTS.entries())for(const b of COURTS.slice(i+1)){
    const extent=(site,t)=>(site.w*Math.abs(Math.cos(site.yaw-t))+site.d*Math.abs(Math.sin(site.yaw-t)))/2;
    const separated=t=>Math.abs((a.x-b.x)*Math.cos(t)-(a.z-b.z)*Math.sin(t))>extent(a,t)+extent(b,t);
    assert.ok([a.yaw,b.yaw].some(t=>separated(t)||separated(t+Math.PI/2)),a.way+' meets '+b.way);
  }
});
