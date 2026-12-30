import * as T from 'three';
import {guestVisit} from './venueGuestPolicy.mjs';
import {advanceCivicWalk,createCivicWalkState,offsetCivicFormation} from './civicFormationMotion.mjs';
import {NeutralVenueVisit} from './NeutralVenueGuest';
import {squareCastAnchors,squareCastSelection,type CivicCastGroup,type CivicCastWorld} from './squareCivicCastPolicy.mjs';

type Anchor={x:number;y:number;z:number};
/** Optional render-only fictional display. Every identity has a stable group
 * in the square; stream nearby groups without inserting them into simulation.
 * Neither a failed load nor an occupied anchor falls back to a combat actor. */
export class SquareCivicCast {
 readonly group=new T.Group();
 private readonly visits=new Map<string,{slot:CivicCastGroup;visit:NeutralVenueVisit}>();
 private selectionAt=-Infinity;
 private previousBudget=0;
 private walkState=createCivicWalkState();
 constructor(private readonly plan:CivicCastGroup[]){this.group.name='Fictional peaceful civic cast';this.group.visible=false;}
 update(permitted:boolean,budget:number,viewer:{x:number;z:number},world:CivicCastWorld,ground:(x:number,z:number)=>number,clear:(a:Anchor)=>boolean,time:number,calmMotion:boolean,reserved?:ReadonlySet<string>){
  if(!permitted||budget<=0){
   this.clear();return;
  }
  const walk=this.plan[0]?.walk;
  const valid=(distance:number)=>offsetCivicFormation(this.plan,walk,distance)
   .every(slot=>!!squareCastAnchors(slot,world,ground,clear));
  const movement=advanceCivicWalk(this.walkState,walk,time,calmMotion,valid);
  const present=offsetCivicFormation(this.plan,walk,movement.position);
  const byId=new Map(present.map(slot=>[slot.id,slot]));
  // Select at a bounded rate (and immediately when the budget changes).
  if(time<this.selectionAt||time-this.selectionAt>=.35||budget!==this.previousBudget){
   this.selectionAt=time;this.previousBudget=budget;
   const eligible=present.filter(slot=>!guestVisit(slot.seed).some(a=>reserved?.has(a.id))&&Math.hypot(slot.center.x-viewer.x,slot.center.z-viewer.z)<24&&!!squareCastAnchors(slot,world,ground,clear));
   const selected=squareCastSelection(eligible,viewer,budget,Array.from(this.visits.keys()));
   const ids=new Set(selected.map(slot=>slot.id));
   for(const [id,item] of this.visits)if(!ids.has(id)){item.visit.dispose();this.visits.delete(id);}
   for(const slot of selected)if(!this.visits.has(slot.id)){
    const visit=new NeutralVenueVisit(slot.seed);
    this.visits.set(slot.id,{slot,visit});this.group.add(visit.group);
   }
  }
  let count=0;
  // Recheck clearance and permission each frame, not just on selection.
  // Do not show either member of a pair until both have loaded.
  for(const {slot:original,visit} of this.visits.values()){
   const slot=byId.get(original.id)??original;
   const near=!visit.ids.some(id=>reserved?.has(id)) && Math.hypot(slot.center.x-viewer.x,slot.center.z-viewer.z)<24;
   const anchors=near?squareCastAnchors(slot,world,ground,clear):null;
   visit.update(!!anchors,anchors,time,calmMotion);
   if(visit.group.visible){
    visit.poseLeisureWalk(movement.phase,movement.speed,movement.heading,movement.dt);
    count+=visit.count;
   }
  }
  this.group.visible=count>0;
 }
 clear(){
  this.group.visible=false;
  for(const {visit} of this.visits.values())visit.dispose();
  this.visits.clear();this.selectionAt=-Infinity;this.previousBudget=0;this.walkState=createCivicWalkState();
 }
 dispose(){this.clear();this.group.removeFromParent();this.group.clear();}
}
