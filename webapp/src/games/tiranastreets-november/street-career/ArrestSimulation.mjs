import {facadeEdges,segmentDistance} from '../../tirana-city-source/sourceCore.mjs';
import {buildingAccessSites} from '../shared/buildingAccess.mjs';
import {WORLD,nearestNode,route,emptyInput} from '../shared/engine.mjs';
import {CITY_PLACES} from '../../tirana-city-source/registry.mjs';
import {clearStreetPoint,roadsidePoint} from '../shared/streetSafety.mjs';
import {groundHeight} from '../../tirana-east/terrainCore.mjs';
import {exitPoint} from './vehicleCore.mjs';
import {cancelActions,MOTOR} from './playerCore.mjs';
import {steerNPC} from '../shared/npcNavigation.mjs';
import {nearestAvailableUnit} from '../shared/policeDispatch.mjs';
import {trafficLanePoints,vehicleSeparation,trafficDecision} from '../shared/trafficSimulation.mjs';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const station=WORLD.buildings.find(b=>String(b.id)==='361451879');
const centre=station?{x:station.p.reduce((n,p)=>n+p[0],0)/station.p.length,z:station.p.reduce((n,p)=>n+p[1],0)/station.p.length}:{x:-320,z:365};
const entrance=station?.p.flatMap((p,i)=>{const q=station.p[(i+1)%station.p.length];return [p,[(p[0]+q[0])/2,(p[1]+q[1])/2]];}).map(p=>roadsidePoint({x:p[0],z:p[1]},.5,true)).filter(Boolean).sort((a,b)=>distance(a,centre)-distance(b,centre))[0];
// Use the existing modeled game doorway, not an inferred real-world entrance.
export function modeledPrecinctRelease(model, isClear=clearStreetPoint) {
  if(!model)return null;
  const {x,z,nx,nz}=model;
  if(![x,z,nx,nz].every(Number.isFinite)||Math.hypot(nx,nz)<.9)return null;
  // Both the threshold position and one deliberate step out must be off the road
  // and clear of neighbouring building footprints.
  const next={x:x+nx,z:z+nz};
  return isClear({x,z},.7)&&isClear(next,.7)
    ? {x,z,heading:Math.atan2(nx,nz),placement:'modeled game doorway'} : null;
}
let modeledAccess;
function mainPrecinctRelease(){
  modeledAccess??=buildingAccessSites(WORLD).find(site=>site.buildingId===POLICE_STATION.buildingId)??false;
  const result=modeledPrecinctRelease(modeledAccess?modeledAccess.entrance:null);
  return result?{...POLICE_STATION,...result}:null;
}
export const POLICE_STATION=Object.freeze({...(entrance||centre),name:'Drejtoria e Policisë Tiranë',buildingId:'361451879',street:'Rruga Sami Frashëri · pranë Myslym Shyrit'});
// Use only mapped police buildings already present in the game. Defer verge
// lookup until a custody event, then reuse the selected walkable release point.
const districtPrecincts=CITY_PLACES.sites.filter(s=>s.category==='police'&&s.name&&s.buildingId!==POLICE_STATION.buildingId);
// The regional world retains named public hosts absent from the central place registry.
// IDs are OSM building ways, names come from the retained host tags. We do not
// reproduce any real entrance, interiors, access restrictions or district boundaries.
const EXTRA_DISTRICT_IDS=new Set(['465230005','485200655','682555962']);
const regionalPrecincts=WORLD.buildings.flatMap(b=>{
  if(!EXTRA_DISTRICT_IDS.has(String(b.id))||!b.name||b.p.length<3)return [];
  const buildingId=String(b.id);
  return [{buildingId,name:b.name,building:b,
    x:b.p.reduce((n,p)=>n+p[0],0)/b.p.length,z:b.p.reduce((n,p)=>n+p[1],0)/b.p.length}];
});
const normalizeStreet=s=>(s??'').normalize('NFD').replace(/\p{M}/gu,'').trim().toLowerCase().replace(/^rruga\s+/,'');
const districtReleaseCache = new Map();
function regionalPrecinctRelease(site){
  if(districtReleaseCache.has(site.buildingId))return districtReleaseCache.get(site.buildingId);
  const address=normalizeStreet(site.building.tags?.['addr:street']);
  const roads=WORLD.roads.filter(r=>!r.bridge&&!r.tunnel&&segmentDistance(site.x,site.z,r.a,r.b)<80);
  const named=address?roads.filter(r=>normalizeStreet(r.name)===address):[];
  const roadCandidates=named.length?named:roads;
  const [minX,minZ,maxX,maxZ]=WORLD.bounds;
  const choices=facadeEdges(site.building.p).flatMap(edge=>{
    if(edge.length<3)return [];
    // Keep the game release just outside the shell, with room to walk away.
    const draft={x:edge.x+edge.nx*2.8,z:edge.z+edge.nz*2.8,nx:edge.nx,nz:edge.nz};
    const next={x:draft.x+draft.nx,z:draft.z+draft.nz};
    if([draft,next].some(q=>q.x<minX+.7||q.x>maxX-.7||q.z<minZ+.7||q.z>maxZ-.7))return [];
    const release=modeledPrecinctRelease(draft);
    if(!release)return [];
    const distanceAt=(x,z)=>Math.min(Infinity,...roadCandidates.map(r=>segmentDistance(x,z,r.a,r.b)));
    const verge=distanceAt(draft.x,draft.z);
    const facesPublicStreet=verge<distanceAt(edge.x,edge.z);
    if(!Number.isFinite(verge)||verge>48)return [];
    return [{score:verge+(facesPublicStreet?0:15),length:edge.length,release}];
  }).sort((a,b)=>a.score-b.score||b.length-a.length);
  const point=choices[0]?.release;
  const release=point?{...point,name:site.name,buildingId:site.buildingId,placement:'authored public frontage proxy'}:null;
  districtReleaseCache.set(site.buildingId,release);
  return release;
}
export function gamePrecinctFor(p){
  const nearest=[...districtPrecincts.filter(site=>!EXTRA_DISTRICT_IDS.has(site.buildingId)),...regionalPrecincts,{...centre,buildingId:POLICE_STATION.buildingId,name:POLICE_STATION.name}]
    .sort((a,b)=>distance(a,p)-distance(b,p));
  for(const site of nearest){
    if(site.buildingId===POLICE_STATION.buildingId){
      const modeled=mainPrecinctRelease();if(modeled)return modeled;
      if(clearStreetPoint(POLICE_STATION,.7))return POLICE_STATION;
      continue;
    }
    if(site.building){const regional=regionalPrecinctRelease(site);if(regional)return regional;continue;}
    const point=roadsidePoint(site,.7,true);
    if(point)return {x:point.x,z:point.z,name:site.name,buildingId:site.buildingId};
  }
  const safe=roadsidePoint(p,.7)??roadsidePoint(centre,.7,true);
  return safe?{x:safe.x,z:safe.z,name:'Rajoni i policisë',buildingId:POLICE_STATION.buildingId}:POLICE_STATION;
}
const CUSTODY_LIMIT=24, RESIST_LIMIT=4;
const notices={pursuit:'Policia po të ndjek · Ndalo!',spray:'Spërkatje me piper',down:'Arrestuar · Qëndro ulur',backup:'Përforcimet po vijnë',escort:'Drejt furgonit të policisë',transport:'Po të çojnë në rajon'};
/** Fictional non-lethal custody sequence, owned by the fixed simulation clock. */
export class ArrestSimulation {
  constructor(sim){this.sim=sim;this.van=null;this.path=[];this.pathIndex=0;this.escort=null;}
  get current(){return this.sim.player.arrest||null;}
  get resisting(){return this.current?.phase==='spray';}
  get locked(){return !!this.current&&!['pursuit','spray'].includes(this.current.phase);}
  get movementLocked(){return this.locked;}
  provoke(officer,kind){
    if(!['police','soldier','military'].includes(officer.kind)||officer.health<=0||this.current)return false;
    const p=this.sim.player;
    p.arrest={phase:'pursuit',at:this.sim.state.elapsed,started:this.sim.state.elapsed,officerId:officer.id,reason:kind,
      ...(kind==='unarmed'?{wantedBefore:p.wanted}:{} )};
    p.wanted=Math.max(p.wanted,65);p.lastCrime=this.sim.state.elapsed;
    officer.lastSeen={x:p.x,z:p.z};officer.lastSeenAt=this.sim.state.elapsed;
    this.sim.body.notice=notices.pursuit;return true;
  }
  phase(phase){
    const c=this.current;if(!c)return;c.phase=phase;c.at=this.sim.state.elapsed;
    this.sim.body.notice=notices[phase];this.sim.event(`arrest-${phase}`);
  }
  surrenderOfficer(){
    const sim=this.sim,p=sim.player,c=this.current;
    if(c?.reason!=='unarmed'||c.phase!=='pursuit'||p.carId||p.aircraftId||p.health<=0)return null;
    return sim.state.npcs.find(n=>['police','soldier','military'].includes(n.kind)&&n.health>0&&
      (n.motion!=='drive'||n.deployed)&&distance(n,p)<5&&sim.hooks.life.clear(n,p))||null;
  }
  canSurrender(){return !!this.surrenderOfficer();}
  accept(n,phase){
    const sim=this.sim,c=this.current,p=sim.player;
    c.officerId=n.id;this.escort=n;
    const sprint=sim.body.sprint;
    p.weapon='';cancelActions(p,sim.body);
    if(phase==='spray')sim.body.sprint=sprint;
    else {p.input=emptyInput();c.destination=gamePrecinctFor(p);c.committedAt=sim.state.elapsed;}
    this.phase(phase);
  }
  resistHit(target){
    if(!this.resisting||target?.id!==this.current.officerId)return false;
    this.release('U lirove · Lëvizja u rikthye');
    return true;
  }
  complete(){
    const sim=this.sim,p=sim.player,c=this.current;
    if(!c||!this.locked)return;
    const station=c.destination??gamePrecinctFor(p);
    p.wanted=0;
    this.release(station.name+' · Je liruar');
    sim.event('arrest-complete',{station});
  }
  surrender(){
    const n=this.surrenderOfficer();
    if(!n)return false;
    this.accept(n,'down');
    return true;
  }
  officer(n,p,dt,env){
    if(!this.current||p!==this.sim.player||!['police','soldier','military'].includes(n.kind))return false;
    const sim=this.sim,c=this.current,now=sim.state.elapsed;
    if(n.motion==='drive'&&!n.deployed)return false;
    if(c.phase==='pursuit'){
      if(env.clear(n,p)){n.lastSeen={x:p.x,z:p.z};n.lastSeenAt=now;}
      const goal=n.lastSeen;
      if(goal&&now-(n.lastSeenAt||0)<15){
        const path=steerNPC(n,goal,env.clear,now);env.along(n,path,3.8,dt);env.collide(n,.45);n.anim='run';
        // Leave a readable warning window and a way to surrender without the
        // effect. The game never switches an unarmed custody scene to shooting.
        if((c.reason!=='unarmed'||now-c.started>=4)&&distance(n,p)<2.3&&env.clear(n,p)&&Math.abs(sim.body.y-groundHeight(n.x,n.z))<1.8&&!p.carId&&!p.aircraftId){
          this.accept(n,'spray');
          sim.combat.emit('pepper-spray',{x:n.x,y:groundHeight(n.x,n.z)+1.35,z:n.z},{toX:p.x,toY:sim.eye().y,toZ:p.z});
        }
      }else{n.speed=0;n.anim='idle';}
    }else{
      n.speed=0;n.heading=Math.atan2(n.x-p.x,n.z-p.z);
      n.anim=n.id===c.officerId?(c.phase==='spray'?'spray':c.phase==='down'||c.phase==='backup'?'cover':'walk'):'idle';
    }
    return true;
  }
  dispatch(){
    const sim=this.sim,p=sim.player;
    const chosen=nearestAvailableUnit(sim.state.units.filter(u=>u.custodyCapable),p,{nearestNode,route},0);
    if(!chosen)return false;
    this.van=chosen.unit;
    Object.assign(this.van,{driver:'custody',duty:'custody',target:null,responding:true,custody:true});
    for(const n of sim.state.npcs.filter(n=>n.unit===this.van.id))n.custody=true;
    this.path=trafficLanePoints(chosen.route);this.pathIndex=0;
    while(this.path[this.pathIndex]&&distance(this.van,this.path[this.pathIndex])<3)this.pathIndex++;
    this.arrivalLimit=Math.min(180,Math.max(45,chosen.cost/5+30));return true;
  }

  drive(dt){
    const van=this.van,goal=this.path[this.pathIndex];if(!van||!goal){if(van)van.speed=0;return true;}
    const d=distance(van,goal),dx=goal.x-van.x,dz=goal.z-van.z;
    van.heading=Math.atan2(-dx,-dz);van.cruise=9;
    const decision=trafficDecision(van,this.sim.cars().filter(c=>distance(c,van)<45),this.sim.state.npcs.filter(n=>!n.custody&&distance(n,van)<25),this.sim.state.elapsed);
    van.speed=Math.max(0,(van.speed||0)+Math.max(-6*dt,Math.min(2.4*dt,decision.target-(van.speed||0))));
    const travel=Math.min(d,van.speed*dt,Math.max(0,decision.gap));
    // Respect traffic ahead instead of driving the backup van through a stopped car.
    const proposed={...van,heading:Math.atan2(-dx,-dz),x:van.x+(d?dx/d*travel:0),z:van.z+(d?dz/d*travel:0)};
    const blocked=this.sim.cars().some(c=>c!==van&&distance(c,van)<18&&vehicleSeparation(proposed,c));
    if(blocked){van.speed=0;return false;}
    van.heading=Math.atan2(-dx,-dz);van.speed=travel/Math.max(dt,.001);
    if(d){van.vx=dx/d*van.speed;van.vz=dz/d*van.speed;van.x+=dx/d*travel;van.z+=dz/d*travel;}
    for(const n of this.sim.state.npcs.filter(n=>n.custody&&n.unit===van.id&&!n.deployed))Object.assign(n,{x:van.x,z:van.z,heading:van.heading,speed:van.speed,motion:'drive'});
    if(d<=travel+.05)this.pathIndex++;
    return this.pathIndex>=this.path.length;
  }
  backupOfficers(){
    if(!this.van)return;
    const occupied=[this.sim.player];
    for(const [i,n] of this.sim.state.npcs.filter(n=>n.unit===this.van.id&&n.health>0).entries()){
      const h=this.van.heading,cos=Math.cos(h),sin=Math.sin(h),side=i%2?1:-1;
      const point=[2.6,-2.6,4,-4].map(offset=>roadsidePoint({
        x:this.van.x+cos*side*2.4+sin*offset,z:this.van.z-sin*side*2.4+cos*offset
      },.45,true)).find(q=>q&&occupied.every(p=>distance(p,q)>1.35));
      if(point){occupied.push(point);Object.assign(n,point,{heading:this.van.heading,speed:0,motion:'walk',anim:'idle',deployed:true,custody:true});}
    }
  }

  release(message){
    const sim=this.sim,p=sim.player;
    // Do not leave the unarmed-only incident in the ordinary armed-response
    // path if arrest is interrupted by unavailable backup or an ended chase.
    if(p.arrest?.reason==='unarmed')p.wanted=Math.min(p.wanted,p.arrest.wantedBefore??0);
    delete p.arrest;sim.body.interaction='free';sim.body.notice=message;sim.body.eye=MOTOR.eye;
    if(this.van)Object.assign(this.van,{driver:'npc',duty:'returning',target:null,responding:false,custody:false,regroup:true,path:[],pathIndex:0,nextRoute:0});
    for(const n of sim.state.npcs)if(n.custody)n.custody=false;
    this.van=null;this.escort=null;
  }
  step(dt){
    const sim=this.sim,p=sim.player,c=this.current;if(!c)return;
    const now=sim.state.elapsed,t=now-c.at;
    if(p.health<=0||p.failed){this.release('');return;}
    // Visual travel is best effort. Committed custody cannot trap controls
    // forever behind a stalled van, missing route, or blocked doorway.
    if(this.locked&&(this.van?.destroyed||now-(c.committedAt??c.at)>=CUSTODY_LIMIT)){this.complete();return;}
    if(c.phase==='pursuit'){
      if(now-c.started>35&&!sim.state.npcs.some(n=>['police','soldier'].includes(n.kind)&&n.health>0&&distance(n,p)<45&&sim.hooks.life.clear(n,p)))this.release('Ai u largua nga ndjekja');
      return;
    }
    if(c.phase==='spray'){
      const officer=this.escort;
      if(!officer||officer.health<=0||distance(officer,p)>3.5){this.release('U lirove · Lëvizja u rikthye');return;}
      if(t>=RESIST_LIMIT&&(!sim.body.action||t>=RESIST_LIMIT+.7))this.accept(officer,'down');
      return;
    }
    if(['backup','escort','transport'].includes(c.phase)&&!this.van){this.complete();return;}
    p.speed=0;p.wanted=Math.max(p.wanted,65);p.input=emptyInput();sim.body.interaction='custody';
    const eye=c.phase==='down'||c.phase==='backup'?.91:c.phase==='transport'?1.05:1.58;
    sim.body.eye+=(eye-sim.body.eye)*(1-Math.exp(-dt*8));
    if(c.phase==='down'&&t>1.6){if(this.dispatch())this.phase('backup');else this.complete();}
    else if(c.phase==='backup'){
      if(this.drive(dt)&&t>1.5){this.boarding=exitPoint(sim.state,this.van,sim.world);if(!this.boarding){this.complete();return;}this.backupOfficers();this.phase('escort');}
      else if(t>this.arrivalLimit)this.complete();
    }else if(c.phase==='escort'&&this.van){
      const van=this.van,target=this.boarding;
      const goal=steerNPC(p,target,(a,b)=>sim.world.clear({...a,y:sim.body.y+1},{...b,y:sim.body.y+1},sim.cars()),now);
      const d=distance(p,goal),step=Math.min(d,dt*1.6),q={x:p.x,y:sim.body.y,z:p.z};
      if(d)sim.world.move(q,(goal.x-p.x)/d*step,(goal.z-p.z)/d*step,sim.body.height,0);
      const vx=(q.x-p.x)/Math.max(dt,.001),vz=(q.z-p.z)/Math.max(dt,.001);
      p.x=q.x;p.z=q.z;sim.body.y=q.y;p.speed=Math.hypot(vx,vz);
      sim.body.travelX=vx;sim.body.travelZ=vz;sim.body.gait+=p.speed*dt*2.6;
      if(this.escort&&p.speed>.1){
        const x=p.x-vz/p.speed*1.12,z=p.z+vx/p.speed*1.12;
        if(sim.world.clearance({x,y:q.y,z},MOTOR.standing)&&
           !sim.state.npcs.some(n=>n!==this.escort&&n.deployed&&distance(n,{x,z})<.95))
          Object.assign(this.escort,{x,z,speed:p.speed,anim:'walk'});
      }
      if(distance(p,target)<.65){
        this.path=trafficLanePoints(route(nearestNode(van.x,van.z),nearestNode(c.destination.x,c.destination.z)));this.pathIndex=0;
        if(!this.path.length){this.complete();return;}
        if(this.escort)Object.assign(this.escort,{unit:van.id,squadId:van.squadId,seat:2,custody:true});
        for(const n of sim.state.npcs.filter(n=>n.unit===van.id))Object.assign(n,{deployed:false,motion:'drive'});
        this.phase('transport');
      }
      else if(t>7)this.complete();
    }else if(c.phase==='transport'){
      if(this.van){p.x=this.van.x;p.z=this.van.z;sim.body.y=groundHeight(p.x,p.z)+.45;}
      if(!this.van||this.drive(dt))this.complete();
    }
  }
}
