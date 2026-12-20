import assert from 'node:assert/strict';
import {test} from 'node:test';
import {TRACKS,makeTrack} from './simulation.mjs';
import {buildingClearance,waterClearance} from './raceCourse.mjs';
import {raceEdgeFixtures,raceLampSites} from './raceEdgeFixtures.mjs';
import {trackSurface} from './tyreBarrierCore.mjs';

test('reflectors and drain grates on every circuit clear each other and the actual kerb edges',()=>{
  for(const {id} of TRACKS){
    const track=makeTrack(id);
    const road=trackSurface(track);
    const placed=raceEdgeFixtures(track);
    assert.deepEqual(placed,raceEdgeFixtures(track));
    assert.ok(placed.some(p=>p.drain) && placed.some(p=>!p.drain),id);
    assert.ok(placed.length<=1000 && placed.length>track.length/14,id);
    const start=track.points[0],fx=Math.sin(start.yaw),fz=Math.cos(start.yaw);
    for(const fixture of placed){
      const dx=fixture.x-start.x,dz=fixture.z-start.z,r=fixture.drain?.31:.13;
      assert.ok(Math.abs(dx*fx+dz*fz)>=.6+r || Math.abs(dx*fz-dz*fx)>=(start.width??track.width)/2+r,id);
    }
    const lines=[];
    for(const polygon of road.polygons)for(const ring of polygon){
      for(let i=1;i<ring.length;i++)lines.push([ring[i-1],ring[i]]);
    }
    for(const [idx,p] of placed.entries()){
      assert.equal(road.clearance(p.x,p.z,.01),0,id);
      const radius=p.drain?Math.hypot(.125,.275):Math.hypot(.045,.11);
      let gap=Infinity;
      for(const [[x,z],[x1,z1]] of lines){
        if(Math.max(x,x1)<p.x-1||Math.min(x,x1)>p.x+1||
           Math.max(z,z1)<p.z-1||Math.min(z,z1)>p.z+1)continue;
        const dx=x1-x,dz=z1-z;
        const k=Math.max(0,Math.min(1,((p.x-x)*dx+(p.z-z)*dz)/(dx*dx+dz*dz||1)));
        gap=Math.min(gap,Math.hypot(p.x-x-k*dx,p.z-z-k*dz));
      }
      assert.ok(gap>=.365+radius,id+' overlaps kerb at '+p.x+', '+p.z);
      for(let j=0;j<idx;j++){
        assert.ok(Math.hypot(placed[j].x-p.x,placed[j].z-p.z)>.62,id+' duplicate fixture');
      }
    }
  }
});

test('race lights and their corresponding night pools respect local widths across all circuits',()=>{
  for(const {id} of TRACKS){
    const track=makeTrack(id),road=trackSurface(track);
    const lamps=raceLampSites(track,buildingClearance,waterClearance);
    assert.ok(lamps.length>0 && lamps.length<=24,id);
    for(const [i,lamp] of lamps.entries()){
      const {x,z,poolX,poolZ}=lamp;
      assert.ok(road.clearance(x,z,1)>=.7,id);
      assert.ok(buildingClearance(x,z)>=1.4&&waterClearance(x,z)>=.25,id);
      assert.equal(road.clearance(poolX,poolZ,1),0,id);
      for(const q of lamps.slice(0,i))assert.ok(Math.hypot(q.x-x,q.z-z)>=4,id);
    }
    assert.deepEqual(raceLampSites(track,()=>0,()=>24),[]);
  }
});
