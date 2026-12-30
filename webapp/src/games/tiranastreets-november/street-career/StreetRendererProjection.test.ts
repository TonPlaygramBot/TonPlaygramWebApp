import * as T from 'three';
import {expect,test,vi} from 'vitest';
import {StreetRenderer} from './StreetRenderer';
import {loadSettings} from './settings';
import {DrivingCameraMotion} from './DrivingCameraMotion';
const present=(StreetRenderer.prototype as any).presentFirstPerson;
test('steady camera skips projection work, cockpit near/FOV changes still reach the matrix',()=>{
  const camera=new T.PerspectiveCamera(74,390/844,.15,600);
  const updates=vi.spyOn(camera,'updateProjectionMatrix');
  const player={x:0,z:0,carId:null};
  const state={players:{local:player},cars:[{id:'car',model:'tirana-bus',x:0,z:0,speed:0,heading:0}]};
  const rig={camera,suspension:{lift:0},vehicleView:'chase',eyeView:true,yaw:0,pitch:0,settings:{fov:74},
    simulation:{body:{y:0,eye:1.7},flight:{},access:{parachute:{open:false}}},
    airMobility:{},followCamera:{reset(){}},bodyRig:{setEyeView(){}}};
  for(let i=0;i<60;i++) present.call(rig,state,'local',1/60);
  expect(updates).toHaveBeenCalledTimes(0);
  rig.vehicleView='cockpit'; (player as any).carId='car';
  present.call(rig,state,'local',1/60);
  expect(camera.near).toBe(.035);
  expect(updates).toHaveBeenCalledTimes(1);
  for(let i=0;i<75;i++) present.call(rig,state,'local',1/60);
  expect(camera.fov).toBe(92); // Enclosed cockpit at 390 × 844 reaches the portrait FOV cap.
  updates.mockClear();
  for(let i=0;i<60;i++) present.call(rig,state,'local',1/60);
  expect(updates).toHaveBeenCalledTimes(0);
  (player as any).carId=null;
  present.call(rig,state,'local',1/60);
  expect(camera.near).toBe(.15);
  expect(updates).toHaveBeenCalledTimes(1);
});

test('fresh settings start on foot in first person, manual views survive loading',()=>{
  expect(loadSettings().walkingView).toBe('eyes');
  for(const view of ['eyes','shoulder','wide']){
    const saved=loadSettings({getItem:()=>JSON.stringify({walkingView:view,drivingView:'wide'})});
    expect(saved.walkingView).toBe(view);
    expect(saved.drivingView).toBe('wide');
  }
});

test('driving preview leads the turn through the regular collision rig and releases on foot',()=>{
  const camera=new T.PerspectiveCamera(74,390/844,.15,600);
  const player={x:0,z:0,carId:'city'};
  const car={id:'city',model:'compact',x:0,z:0,speed:36,heading:0};
  const state={players:{local:player},cars:[car]};
  const driveMotion=new DrivingCameraMotion(),update=vi.fn();
  const rig={camera,suspension:{lift:0},driveMotion,vehicleView:'chase',eyeView:true,yaw:0,pitch:0,settings:{fov:74,shake:.35},
    simulation:{body:{y:0,eye:1.7},flight:{},cars:()=>[car],access:{parachute:{open:false}}},
    airMobility:{},followCamera:{reset(){},update},bodyRig:{setEyeView(){}}};
  for(let i=0;i<60;i++){
    rig.yaw=car.heading=i/60;
    present.call(rig,state,'local',1/60);
  }
  const [,view]=update.mock.calls[59];
  expect(view.yaw).toBeLessThan(rig.yaw);
  expect(view.lookYaw).toBeGreaterThan(rig.yaw);
  expect(view.cast).toBeInstanceOf(Function);
  expect(camera.fov).toBeGreaterThan(79);
  player.carId='';
  present.call(rig,state,'local',1/60);
  expect(driveMotion.trail).toBe(0);
  expect(driveMotion.extraFov).toBe(0);
  expect(camera.fov).toBeCloseTo(74);
  expect(camera.position.y).toBeCloseTo(1.7);
});

test('wide respects a small manual drag, motion preferences and a cut to the driver seat',()=>{
  const camera=new T.PerspectiveCamera(74,390/844,.15,600);
  const car={id:'van',model:'van',x:0,z:0,speed:18,heading:0};
  const state={players:{local:{x:0,z:0,carId:car.id}},cars:[car]};
  const driveMotion=new DrivingCameraMotion(),update=vi.fn();
  const rig={camera,suspension:{lift:0},driveMotion,vehicleView:'wide',manualLookActive:false,reduceMotion:{matches:false},
    yaw:0,pitch:0,settings:{fov:74,shake:.35},
    simulation:{body:{y:0,eye:1.7},flight:{},cars:()=>[car],access:{parachute:{open:false}}},
    airMobility:{},followCamera:{reset(){},update},bodyRig:{setEyeView(){}}};
  const frame=()=>{
    car.heading+=.01;
    car.speed+=.06;
    rig.yaw=car.heading+.01;
    present.call(rig,state,'local',1/60);
    return update.mock.lastCall?.[1];
  };
  frame();
  expect(frame().distance).toBeGreaterThan(10+1.5*car.speed/36);
  rig.manualLookActive=true;
  expect(frame()).toMatchObject({yaw:rig.yaw,lookYaw:rig.yaw,pitch:-.16});
  expect(driveMotion.surge).toBe(0);
  rig.manualLookActive=false;
  for (const reduced of [true,false]){
    rig.reduceMotion.matches=reduced;
    rig.settings.shake=reduced?.35:0;
    expect(frame()).toMatchObject({yaw:rig.yaw,lookYaw:rig.yaw,distance:10});
    expect(camera.fov).toBeCloseTo(74);
  }
  rig.settings.shake=.35;
  frame(); frame();
  expect(driveMotion.surge).toBeGreaterThan(0);
  rig.vehicleView='cockpit';
  frame();
  expect(camera.fov).toBe(92); // Enclosed cockpit at 390 × 844 reaches the portrait FOV cap.
  expect(driveMotion.surge).toBe(0);
  expect(driveMotion.trail).toBe(0);
});

test('the 90 Hz eye and visible body share one sampled pose, leaving the live position intact',()=>{
  const camera=new T.PerspectiveCamera(74,390/844,.15,600);
  const player={x:1,z:-2,carId:null},body={y:0,eye:1.7,gait:2,grounded:true};
  const state={players:{local:player},mode:'solo',cars:[],elapsed:1};
  const update=vi.fn();
  const rig={camera,suspension:{lift:0},eyeView:true,yaw:0,pitch:0,settings:{fov:74},
    simulation:{body,flight:{},access:{parachute:{open:false}}},
    footPose:{x:.95,z:-1.98,y:.02,gait:1.92},applyPrivateHead(){},royalePickupTimes:new WeakMap(),
    pavement:{update:()=>.03,lift:.03},landscape:{setLanaRider(){}},
    airMobility:{},followCamera:{reset(){}},bodyRig:{update,setEyeView(){}}};
  (StreetRenderer.prototype as any).presentLocalPlayer.call(rig,{},state,'local',1/90);
  present.call(rig,state,'local',1/90);
  expect(update.mock.calls[0][1]).toMatchObject({x:.95,z:-1.98});
  expect(update.mock.calls[0][2]).toMatchObject({y:.05,gait:1.92});
  expect(camera.position.x).toBe(.95);
  expect(camera.position.z).toBe(-1.98);
  expect(camera.position.y).toBeCloseTo(1.75);
  expect(player).toEqual({x:1,z:-2,carId:null});
  expect(body.gait).toBe(2);
});

test.each(['shoulder','wide'])('%s follows the foot sample at a nearby wall and retains armed sight lines',walkingView=>{
  const camera=new T.PerspectiveCamera(74,390/844,.15,600);
  const player={x:1,z:-2,carId:null,weapon:''};
  const eye={x:1,y:1.7,z:-2};
  const cast=vi.fn((from:T.Vector3)=>({distance:1,point:{x:from.x,y:from.y,z:from.z-1}}));
  const move=vi.fn();
  const rig={camera,eyeView:false,yaw:0,pitch:0,settings:{fov:74,walkingView},
    walkingEye:new T.Vector3(),footPose:{x:.95,z:-1.98,y:.02,gait:1.92},
    simulation:{body:{y:0,eye:1.7},eye:()=>eye,world:{cast},cars:()=>[],flight:{},access:{parachute:{open:false}}},
    airMobility:{},followCamera:{update:move},bodyRig:{setEyeView(){}}};
  const frame=()=>present.call(rig,{players:{local:player},mode:'solo',cars:[],npcs:[]},'local',1/90);
  frame();
  const view=move.mock.calls[0][1];
  expect(view.anchor.x).toBe(.95);
  expect(view.aimTarget.x).toBe(view.anchor.x);
  player.weapon='armed';
  frame();
  expect(move.mock.calls[1][1].aimTarget.x).toBe(eye.x);
});
