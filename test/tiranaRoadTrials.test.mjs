import assert from 'node:assert/strict';
import {test} from 'node:test';
import {WORLD,FREE_ROAM,createState,collideVehicle,MISSIONS} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {WEAPONS,STARTER_WEAPON} from '../webapp/src/games/tiranastreets-november/shared/weapons.mjs';
import {buildMapGraph,findMapRoute} from '../webapp/src/games/tiranastreets-november/map/mapCore.mjs';
import {StreetSimulation} from '../webapp/src/games/tiranastreets-november/street-career/StreetSimulation.mjs';
import {createCampaign} from '../webapp/src/games/tiranastreets-november/street-career/campaignCore.mjs';
import {ROAD_TRIALS,RoadTrials,normalizeRoadRecords,trialMedal} from '../webapp/src/games/tiranastreets-november/street-career/roadTrials.mjs';

const city=()=>createState([{id:'local',name:'You'}],FREE_ROAM.id,'solo');
const driver={carId:'local-car',health:100,speed:8};
const cross=(trials,dt=1)=>trials.tick(dt,{...driver,...trials.target},500);

test('the starting sedan can reach both loops and each directed route clears static collisions',()=>{
  const graph=buildMapGraph(WORLD,'drive'),state=city();
  const car=state.cars.find(c=>c.id==='car-local');
  for(const course of ROAD_TRIALS){
    const {gates}=course;
    const approach=findMapRoute(graph,car,gates[0]);
    assert.ok(approach.reachable&&approach.distance<200);
    let metres=0;
    for(const [i,from] of gates.entries()){
      const leg=findMapRoute(graph,from,gates[(i+1)%gates.length]);
      assert.ok(leg.reachable&&leg.accessDistance<.01,course.name);
      metres+=leg.distance;
      for(let j=1;j<leg.points.length;j++){
        const a=leg.points[j-1],b=leg.points[j];
        const dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);
        for(let m=0;m<length;m++){
          const probe={...car,x:a.x+dx*m/length,z:a.z+dz*m/length,heading:Math.atan2(-dx,-dz)};
          assert.equal(collideVehicle(probe).length,0,course.name+' after '+from.name);
        }
      }
    }
    assert.equal(Math.round(metres),course.metres);
  }
});

test('only a moving driver starts the clock, and gates require the same vehicle in order',()=>{
  const board=new RoadTrials();
  assert.equal(board.start('missing'),false);
  assert.ok(board.start('pyramid'));
  assert.equal(board.start('toptani'),false);
  const start=board.target;
  for(const invalid of [{speed:0},{carId:null},{aircraftId:'plane'},{health:0},{arrest:{}}])
    assert.equal(board.tick(10,{...driver,...start,...invalid},10),undefined);
  assert.equal(board.active.time,0);
  assert.equal(cross(board,60),'start');
  assert.equal(board.active.time,0);
  const wrong=board.active.course.gates[3];
  assert.equal(board.tick(3,{...driver,...wrong},63),undefined);
  assert.equal(board.active.stage,1);
  assert.equal(cross(board,15),'split');
  assert.deepEqual(board.active.splits,[18000]);
  for(const carId of ['other-car',null]){
    assert.equal(board.tick(1,{...driver,...board.target,carId},79),'reset');
    assert.equal(board.target,start);
    assert.equal(board.active.time,0);
    assert.deepEqual(board.active.splits,[]);
    assert.equal(cross(board),'start');
  }
  assert.equal(board.cancel(),true);
  assert.equal(board.task(),undefined);
  assert.deepEqual(board.records,{});
});

test('a late finish counts, faster complete laps replace the reference splits and old saves migrate',()=>{
  const board=new RoadTrials(),campaign=createCampaign(MISSIONS,WEAPONS,STARTER_WEAPON);
  const lap=times=>{
    assert.ok(board.start('toptani'));
    assert.equal(cross(board),'start');
    for(const dt of times.slice(0,-1))assert.equal(cross(board,dt),'split');
    assert.equal(cross(board,times.at(-1)),'finish');
    assert.equal(board.active,null);
    return trialMedal(board.result.course,board.result.splits.at(-1));
  };
  assert.equal(lap([60,70,65,80]),'Bronze');
  assert.equal(lap([55,55,55,45]),'Silver');
  assert.equal(lap([32,43,40,30]),'Gold');
  assert.equal(lap([30,50,42,32]),'Silver');
  assert.equal(board.result.improved,false);
  assert.deepEqual(board.result.previous,[32000,75000,115000,145000]);
  assert.deepEqual(board.records.toptani,{runs:4,splits:board.result.previous});
  const profile=campaign.normalize({version:1,completed:['first-shift']});
  assert.deepEqual(profile.roadTrials,{});
  let saved=null;
  const storage={setItem:(_,value)=>{saved=value;},getItem:()=>saved};
  assert.ok(campaign.save(storage,{...profile,roadTrials:board.records}));
  const loaded=campaign.load(storage);
  assert.deepEqual(loaded,{...profile,roadTrials:board.records});
  assert.deepEqual(campaign.begin(loaded,'lana-run').roadTrials,board.records);
  for(const splits of [[1],[0,1,2,3],[1,4,3,5],[1,2,3,NaN],[1,2,3,Infinity],[1,2,3,'4']]){
    assert.deepEqual(normalizeRoadRecords({toptani:{runs:1,splits},bad:board.records.toptani}),{});
  }
});

test('real free roam advances trial events on the fixed simulation step and suspends while paused',()=>{
  const state=city(),sim=new StreetSimulation(state),trials=sim.roadTrials;
  const car=state.cars.find(c=>c.id==='car-local'),player=sim.player;
  const cash=player.cash,dispatch=structuredClone(sim.dispatch.data);
  car.driver=player.id;
  player.carId=car.id;
  const step=()=>{
    Object.assign(car,{x:trials.target.x,z:trials.target.z,speed:6,vx:0,vz:0});
    sim.step(1/60);
  };
  assert.ok(trials.start('pyramid'));
  step();
  assert.equal(trials.active.stage,1);
  sim.pause();
  step();
  assert.equal(trials.active.stage,1);
  assert.equal(trials.active.time,0);
  sim.resume();
  for(let i=0;i<5;i++)step();
  assert.deepEqual(sim.events.filter(e=>e.kind==='road-trial').map(e=>e.targetId),
    ['start','split','split','split','split','finish']);
  assert.equal(trials.records.pyramid.runs,1);
  assert.equal(player.cash,cash);
  assert.deepEqual(sim.dispatch.data,dispatch);
  assert.equal(state.phase,'active');
  assert.ok(trials.start('toptani'));
  assert.ok(sim.beginMission('first-shift'));
  assert.equal(trials.active,null);
  assert.equal(trials.records.pyramid.runs,1);
  assert.equal(new StreetSimulation(city(),sim.world,{civicWalk:false}).roadTrials,null);
});
