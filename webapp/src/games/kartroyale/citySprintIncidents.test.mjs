import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRacer,STEP,stepRacer} from './legacySimulation.mjs';
import {createCitySprintRivalPolicy} from './citySprintRivals.mjs';
import {createDrivingWorld} from './freeRoamCore.mjs';
import {startOpenSprint,stepOpenSprint} from './openCitySprint.mjs';

const course={path:[{a:[0,0],b:[0,200],width:12}]};
const track={topology:'open',width:12,length:200,points:[{x:0,z:0},{x:0,z:200}]};
const world=createDrivingWorld({roads:[{...course.path[0],w:12}],bounds:[-30,-30,30,250],buildings:[]});
const finish={x:0,z:200,dx:0,dz:1,halfWidth:4,distance:200};
const peer=(id,x,z,speed)=>({id,x,z,speed,yaw:0});
const setup=(x=0,z=0,speed=18)=>{
 const r=createRacer(track,'r','Arben',1,false,{x,z,yaw:0,index:0});
 r.speed=speed;
 return {r,policy:createCitySprintRivalPolicy(course,1)};
};

test('a passing rival checks both sides including faster karts coming from behind',()=>{
 const slow=peer('slow',0,13,9),rear=peer('rear',3,-5,32),left=peer('left',-3,-1,18);
 const decide=peers=>{
  const {r,policy}=setup();
  return policy.next(r,STEP,peers,STEP,finish);
 };
 assert.ok(decide([slow]).steer<0);
 const alternate=decide([slow,rear]);
 assert.ok(alternate.steer>0,'switch to the unoccupied side');
 assert.deepEqual(alternate,decide([rear,slow]),'peer enumeration does not change the input');
 const boxed=decide([slow,left,rear]);
 assert.equal(boxed.boost,false);
 assert.equal(boxed.throttle,false);
 assert.equal(boxed.brake,true);
 assert.deepEqual(decide([slow,{...rear,retired:true}]),decide([slow]));
});

test('the pass holds until clear, then returns smoothly to the regular line on real pedals',()=>{
 const {r,policy}=setup(),slow=peer('slow',0,14,8);
 let alongside=0;
 for(let i=1;i<=360;i++){
  const t=i*STEP,input=policy.next(r,t,[slow],STEP,finish);
  stepRacer(r,input,track,STEP,t,'pro',world,true);slow.z+=slow.speed*STEP;
  if(Math.abs(slow.z-r.z)<2.4){
   alongside++;
   assert.ok(r.x>=1.8,'keep clearance while alongside');
  }
  assert.ok(Math.abs(r.x)<5,'stay inside the road');
 }
 assert.ok(alongside>=5&&r.z>slow.z+5);
 assert.ok(Math.abs(r.x-.68)<.3,'move back after clearing the other kart');
});

test('an offset miss at the end of the road backs up and crosses the actual timing gate once',()=>{
 const {r,policy}=setup(5,206,0);
 // Model a contact displacing the kart across the end outside the timing span.
 let state=stepOpenSprint(startOpenSprint(),[finish],{x:5,z:199},r,{elapsed:0});
 assert.equal(state.finished,false);
 let backedUp=false;
 for(let i=1;i<480&&!state.finished;i++){
  const before={x:r.x,z:r.z},t=i*STEP,input=policy.next(r,t,[],STEP,finish);
  stepRacer(r,input,track,STEP,t,'pro',world,true);
  if(r.z<196)backedUp=true;
  state=stepOpenSprint(state,[finish],before,r,{elapsed:t});
 }
 assert.ok(backedUp);
 assert.equal(state.finished,true);
 assert.equal(state.nextGate,1);
 assert.equal(r.recoveryAt,-10,'no reset or free checkpoint');
});

test('a wall stall tries reverse before requesting a safe checkpoint reset',()=>{
 const {r,policy}=setup(0,85,0);
 // The sprint driver provides the legal recovery position. No direct changes to the kart.
 const checkpoint={...finish,z:40,distance:40};
 r.roamRecovery={x:0,z:40,yaw:0};r.wallContact=true;
 const before={...r},rear=peer('behind',0,82,0),occupied=peer('passing',0,40,16);
 policy.next({...r,z:39,wallContact:false},0,[],STEP,checkpoint);
 let backedUp=false;
 for(let i=1;i<360;i++){
  const input=policy.next(r,i*STEP,i<60?[rear]:[occupied],STEP,finish);
  if(i<60)assert.equal(input.reverse,false,'do not reverse into another kart');
  if(i<30)assert.equal(input.throttle,true,'brief contact is not a reset');
  if(input.reverse)backedUp=true;
  assert.equal(input.recover,undefined,'do not reset onto another kart');
 }
 assert.equal(backedUp,true);
 const reset=policy.next(r,6,[],STEP,finish);
 assert.equal(reset.recover,true);
 assert.deepEqual(r,before);
 stepRacer(r,reset,track,STEP,6,'pro',world,true);
 assert.equal(r.z,40);
 assert.equal(r.recoveryAt,6);
 const resume=policy.next(r,6+STEP,[],STEP,finish);
 assert.equal(resume.throttle,true);
 assert.equal(resume.recover,undefined);
 assert.equal(policy.progress,40);
});

test('stopped traffic without a wall never triggers a reset or a forced pass',()=>{
 const {r,policy}=setup(0,0,0);
 r.roamRecovery={x:0,z:-20,yaw:0};
 const line=[peer('queue',0,3,0),peer('right',3,1,0),peer('left',-3,1,0)];
 for(let i=1;i<=420;i++){
  const input=policy.next(r,i*STEP,line,STEP,finish);
  assert.equal(input.recover,undefined);
  assert.equal(input.reverse,false);
  assert.equal(input.throttle,false);
  assert.equal(input.boost,false);
 }
 assert.equal(policy.next(r,8,[],STEP,finish).throttle,true);
});

test('even a corner specialist can back up for clearance and get around a stalled kart',()=>{
 const {r}=setup(0,10,0),policy=createCitySprintRivalPolicy(course,2),parked=peer('parked',0,13,0);
 let minimum=Infinity;
 for(let i=1;i<=360;i++){
  const t=i*STEP,input=policy.next(r,t,[parked],STEP,finish);
  assert.equal(input.recover,undefined);
  stepRacer(r,input,track,STEP,t,'pro',world,true);
  minimum=Math.min(minimum,Math.hypot(parked.x-r.x,parked.z-r.z));
 }
 assert.ok(minimum>1.8,'pass without bumper contact');
 assert.ok(r.z>parked.z+8);
});

test('a narrow road leaves insufficient margin to pull around the centre of a stationary kart',()=>{
 const {r}=setup(0,10,0),policy=createCitySprintRivalPolicy({path:[{...course.path[0],width:6}]},1);
 const stationary=peer('parked',0,13,0);
 for(let i=1;i<=180;i++){
  const input=policy.next(r,i*STEP,[stationary],STEP,finish);
  assert.equal(input.reverse,false);
  assert.equal(input.throttle,false);
 }
});

test('an offset queue waits for the passing lane and the space behind to clear',()=>{
 const {r}=setup(-1.36,3,0);
 const policy=createCitySprintRivalPolicy({path:[{...course.path[0],width:6.2}]},1);
 const parked=peer('parked',-1.36,6,0),beside=peer('beside',1.36,3,0),behind=peer('rear',-1.36,0,0);
 for(let i=1;i<=120;i++){
  const input=policy.next(r,i*STEP,[parked,i<=60?beside:behind],STEP,finish);
  assert.equal(input.reverse,false);
  assert.equal(input.throttle,false);
  assert.equal(input.recover,undefined);
 }
 assert.equal(policy.next(r,121*STEP,[parked],STEP,finish).reverse,true);
});

test('a moving kart broadside to the road does not trigger the parked-kart manoeuvre',()=>{
 const {r,policy}=setup(0,3,0);
 const crossing={...peer('crossing',-.75,6,1.5),yaw:Math.PI/2};
 for(let i=1;i<=60;i++){
  const input=policy.next(r,i*STEP,[crossing],STEP,finish);
  assert.equal(input.reverse,false);
  assert.equal(input.throttle,false);
  crossing.x+=crossing.speed*STEP;
 }
});

test('reverse checks a closing kart behind and resumes when it clears',()=>{
 const {r,policy}=setup(0,207,0);
 const catching=peer('rear',0,199,22);
 let input;
 for(let i=1;i<=45;i++)input=policy.next(r,i*STEP,[catching],STEP,finish);
 assert.equal(input.reverse,false);
 assert.equal(input.throttle,false);
 assert.equal(policy.next(r,46*STEP,[],STEP,finish).reverse,true);
});
