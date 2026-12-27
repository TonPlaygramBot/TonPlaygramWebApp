import assert from 'node:assert/strict';
import test from 'node:test';
import {turnGuides} from './turnGuideCore.mjs';
import {buildingClearance} from './raceCourse.mjs';
import {sampleCircuitDistance} from './circuitMetrics.mjs';
import {routeCue,circuitNotes} from './raceNavigation.mjs';
import {CAREER_COURSES,makeCareerCourse} from './careerCourses.mjs';
import {TIRANA_CUP_TRACKS,makeCupTrack} from './tiranaCupTracks.mjs';

const boards=track=>turnGuides(track,{clearanceAt:buildingClearance});
const ahead=(from,to,track)=>(to-from+track.length)%track.length;

test('Gurakuqi warns of the right-hand turn past the short opposite kink',()=>{
  const track=makeCupTrack('royal-gurakuqi');
  const bend=circuitNotes(track).turns.find(t=>t.at>440&&t.at<450);
  assert.ok(bend.change<0);
  const signs=boards(track).filter(g=>ahead(g.at,bend.at,track)<33);
  assert.ok(signs.some(g=>g.direction==='right'&&ahead(g.at,bend.at,track)>15));
  assert.ok(signs.every(g=>g.direction==='right'));
});

test('city, return and Cup boards agree with imminent turns and retain sharp bend coverage',()=>{
  const tracks=[...CAREER_COURSES.map(t=>makeCareerCourse(t.id)),...TIRANA_CUP_TRACKS.map(t=>makeCupTrack(t.id))];
  for(const track of tracks){
    const signs=boards(track);
    for(const bend of circuitNotes(track).turns){
      if(Math.abs(bend.change)<1)continue;
      assert.ok(signs.some(g=>ahead(g.at,bend.at,track)<45&&g.direction===(bend.change<0?'right':'left')),
        track.id+' missing major turn '+bend.at);
    }
    for(const [i,g] of signs.entries()){
      assert.ok(buildingClearance(g.x,g.z)>=1,track.id);
      assert.ok(ahead(g.at,signs[(i+1)%signs.length].at,track)>=28-1e-6,track.id);
      for(let distance=0;distance<=6;distance++){
        const pose=sampleCircuitDistance(track,g.at-distance);
        const cue=routeCue({track,playerId:'me',racers:[{...pose,id:'me',lap:1,nextGate:1,speed:24}]});
        if(cue.kind==='corner'&&cue.metres<=33)
          assert.equal(g.direction,cue.direction,track.id+' sign at '+g.at);
      }
    }
  }
});

test('a blocked board can move, and a gentle sweep before a distant opposite bend stays marked',()=>{
  const track=makeCareerCourse('tirana-sadik-petrela');
  const signs=boards(track);
  assert.ok(signs.some(s=>s.direction==='right'&&s.at>145&&s.at<165));
  const first=signs[0];
  const moved=turnGuides(track,{clearanceAt:(x,z)=>Math.hypot(x-first.x,z-first.z)});
  assert.ok(moved.some(s=>s.at>first.at&&s.at<first.at+28&&s.direction===first.direction));
  assert.deepEqual(turnGuides(track,{clearanceAt:()=>0}),[]);
});
