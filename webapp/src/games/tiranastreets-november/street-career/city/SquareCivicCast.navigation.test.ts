// @vitest-environment node
import {expect,it,vi} from 'vitest';
import {SquareCivicCast} from './SquareCivicCast';

// Exercise the real selection, occupancy and gait clock without fetching GLBs.
vi.mock('./NeutralVenueGuest',async()=>{
 const {Group}=await import('three');
 const {guestVisit}=await import('./venueGuestPolicy.mjs');
 return {NeutralVenueVisit:class {
  group=new Group();
  ids:string[];
  constructor(seed:number){this.ids=guestVisit(seed).map(a=>a.id);}
  get count(){return this.ids.length;}
  update(allowed:boolean,anchors:unknown){
   this.group.visible=allowed;this.group.userData.anchors=anchors;
  }
  poseLeisureWalk(phase:number,speed:number,heading:number,dt:number){
   this.group.userData.pose={phase,speed,heading,dt};
  }
  dispose(){this.group.removeFromParent();}
 }};
});

function fixture(){
 const walk={x:1,z:0,length:2.5};
 const cast=new SquareCivicCast([
  {id:'solo',seed:0,center:{x:0,z:0},anchors:[{x:0,z:0}],walk},
  {id:'duo',seed:1,center:{x:1,z:4},anchors:[{x:0,z:4},{x:2,z:4}],walk}
 ]);
 const world={surface:()=>0,clearance:()=>true};
 let frame=0;
 const update=(clear:(p:{x:number;z:number})=>boolean=()=>true,calm=false,budget=4)=>{
  cast.update(true,budget,{x:0,z:0},world,()=>0,clear,frame++/60,calm);
 };
 for(let i=0;i<80;i++)update();
 const [solo,pair]=cast.group.children;
 return {cast,update,solo,pair};
}

it('samples each current and candidate position once even during reselection',()=>{
 const {cast,update,solo,pair}=fixture();
 const probes:string[]=[];
 const before=solo.userData.anchors[0].x;
 update(p=>{probes.push(p.x+':'+p.z);return true;},false,3);
 expect(probes).toHaveLength(6);
 expect(new Set(probes).size).toBe(6);
 expect(solo.userData.anchors[0].x-before).toBeCloseTo(.72/60);
 expect(pair.userData.anchors[0].x).toBe(solo.userData.anchors[0].x);
 expect(pair.userData.pose).toEqual(solo.userData.pose);
 expect(pair.userData.pose.speed).toBeCloseTo(.72);
 cast.dispose();
});

it('rejects a blocked next step atomically, rechecks occupants while stationary and resumes in phase',()=>{
 const {cast,update,solo,pair}=fixture();
 const x=solo.userData.anchors[0].x,phase=solo.userData.pose.phase;
 update(p=>p.z!==4||p.x<=x+2);
 expect(solo.userData.anchors[0].x).toBe(x);
 expect(pair.visible).toBe(true);
 expect(solo.userData.pose).toMatchObject({phase,speed:0});
 update(p=>p.z!==4||p.x<2,true);
 expect(pair.visible).toBe(false);
 expect(solo.visible).toBe(true);
 update(()=>true,true);
 expect(pair.visible).toBe(true);
 expect(pair.userData.pose).toMatchObject({phase,speed:0});
 update();
 expect(pair.userData.anchors[0].x-x).toBeCloseTo(.72/60);
 expect(solo.userData.pose.phase-phase).toBeCloseTo(.72/60*Math.PI*2/.66);
 cast.dispose();
});

it('drops the layout when the budget goes away and restarts at the original anchors',()=>{
 const {cast,update,solo}=fixture();
 expect(solo.userData.anchors[0].x).toBeGreaterThan(0);
 const clear=vi.fn(()=>true);
 update(clear,false,0);update(clear,false,0);
 expect(clear).not.toHaveBeenCalled();
 expect(cast.group.children).toHaveLength(0);
 expect(cast.group.visible).toBe(false);
 update();
 expect(cast.group.children[0].userData.anchors[0].x).toBe(0);
 expect(cast.group.children[0].userData.pose).toMatchObject({phase:0,speed:0,dt:0});
 cast.dispose();
});
