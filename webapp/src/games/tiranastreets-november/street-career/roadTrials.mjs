import {TrialRecorder} from './trialGhost.mjs';

// Gates sit on directed roads in the November WORLD. The wide boulevard has
// two carriageways. Either side counts, even if the driver misses the ribbon.
const gate=(name,x,z,radius=9)=>Object.freeze({name,x,z,radius});
export const ROAD_TRIALS=Object.freeze([
  Object.freeze({
    id:'pyramid',name:'Pyramid loop',metres:1442,gold:135,silver:200,
    gates:Object.freeze([
      gate('Rinia Park',37.18,270.76,14),
      gate('Pyramid',84.89,502.32,14),
      gate('Ismail Qemali',43.29,722.05),
      gate('Ibrahim Rugova',-101.59,484.9),
      gate('Myslym Shyri',-70.75,193.42)
    ])
  }),
  Object.freeze({
    id:'toptani',name:'Clock Tower loop',metres:1459,gold:145,silver:210,
    gates:Object.freeze([
      gate('Rinia Park',47.41,275.22,14),
      gate('Zhan d’Ark',301.36,338.88),
      gate('Xhorxh W. Bush',426.93,60.38),
      gate('Clock Tower',69.55,35.88)
    ])
  })
]);

export function trialMedal(course,ms) {
  return ms<=course.gold*1000?'Gold':ms<=course.silver*1000?'Silver':'Bronze';
}

// Save only cumulative splits from the fastest complete lap. Comparing all
// gates to the same lap keeps the final delta equal to the actual improvement.
export function normalizeRoadRecords(raw) {
  const records={};
  for(const {id,gates} of ROAD_TRIALS){
    const record=raw?.[id], splits=record?.splits;
    if(!Number.isSafeInteger(record?.runs)||record.runs<1||
      !Array.isArray(splits)||splits.length!==gates.length)continue;
    const times=Array.from(splits);
    if(times.every((n,i)=>Number.isSafeInteger(n)&&n>(i?times[i-1]:0)&&n<=86_400_000))
      records[id]={runs:Math.min(record.runs,999999),splits:times};
  }
  return records;
}

export class RoadTrials {
  #ghosts=new Map();
  #recorder=null;
  #showGhost=true;
  constructor(records) {
    this.restore(records);
  }
  restore(records) {
    this.#ghosts.clear();
    this.#recorder=null;
    this.records=normalizeRoadRecords(records);
    this.active=null;
    this.result=null;
  }
  start(id) {
    const course=ROAD_TRIALS.find(c=>c.id===id);
    if(!course||this.active)return false;
    this.active={course,stage:0,time:0,splits:[],carId:null};
    this.result=null;
    return true;
  }
  cancel() {
    if(!this.active)return false;
    this.#recorder=null;
    this.active=null;
    return true;
  }
  get showGhost(){return this.#showGhost;}
  toggleGhost(){this.#showGhost=!this.#showGhost;}
  sessionLap(id){return this.#ghosts.get(id);}
  ghostPose(){
    const run=this.active;
    if(!this.#showGhost||!run?.stage)return null;
    return this.#ghosts.get(run.course.id)?.pose(Math.round(run.time*1000))??null;
  }
  get target() {
    const run=this.active;
    if(run)return run.course.gates[run.stage%run.course.gates.length];
  }
  task() {
    if(!this.active)return;
    const {course,stage}=this.active;
    const id='trial:'+course.id+':'+stage;
    const label=!stage?'Start':stage===course.gates.length?'Finish':'Gate '+stage;
    const name=label+' · '+this.target.name;
    return {name,detail:course.name+' · Drive through the marker in the same vehicle.',
      point:{...this.target,id,name},followStopId:id};
  }
  tick(dt,player,elapsed) {
    const run=this.active;
    if(!run||!Number.isFinite(dt)||dt<=0)return;
    const {course,stage}=run;
    const driving=player.carId&&!player.aircraftId&&player.health>0&&!player.arrest&&!player.failed;
    if(stage&&(!driving||player.carId!==run.carId)){
      this.cancel();
      this.start(course.id);
      return 'reset';
    }
    if(stage)run.time+=dt;
    const gate=this.target;
    const crossed=driving&&Math.abs(player.speed)>.5&&
      Math.hypot(player.x-gate.x,player.z-gate.z)<=gate.radius;
    const ms=Math.round(run.time*1000);
    if(stage&&!(crossed&&stage===course.gates.length))this.#recorder?.push(ms,player);
    if(!crossed)return;
    if(!stage){
      this.#recorder=new TrialRecorder();
      this.#recorder.push(0,player);
      run.carId=player.carId;
      run.stage++;
      return 'start';
    }
    run.splits.push(ms);
    if(stage<course.gates.length){
      run.stage++;
      return 'split';
    }
    const session=this.#ghosts.get(course.id);
    if(!session||ms<session.timeMs){
      const lap=this.#recorder?.push(ms,player,true);
      if(lap)this.#ghosts.set(course.id,lap);
    }
    this.#recorder=null;
    const previous=this.records[course.id];
    const improved=!previous||ms<previous.splits.at(-1);
    this.records={...this.records,[course.id]:{
      runs:Math.min(999999,(previous?.runs??0)+1),
      splits:improved?[...run.splits]:previous.splits
    }};
    this.result={course,splits:run.splits,previous:previous?.splits,improved,until:elapsed+10};
    this.active=null;
    return 'finish';
  }
}
