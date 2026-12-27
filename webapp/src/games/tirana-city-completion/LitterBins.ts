import {Group} from 'three';
import {STREET_BASKETS} from '../tiranastreets-november/streetBasketsData.mjs';
import {LitterBinDetail,SMALL} from './LitterBinDetail';

const slattedSites=new Map(STREET_BASKETS.map(site=>[site[0],site]));
type Point={x:number;z:number;kind?:string;id?:string;y?:number;yaw?:number;scale?:number};

// The reviewed sidewalk list is a subset of the mapped litter bins.
// Use it to select a model, never as another set of placements.
function isSlatted(p:Point){
 const site=p.id&&slattedSites.get(p.id);
 return site&&p.kind==='litter_bin'&&site[1]===p.x&&site[2]===p.z;
}

export class LitterBins {
 readonly group=new Group();
 private readonly standard=new LitterBinDetail();
 private readonly slatted=new LitterBinDetail({
  url:'/assets/tirana-streets/environment/civic/slatted-bin.glb',
  name:'Tirana:mapped-slatted-bins-detail',capacity:3,radius:24
 });
 constructor(private readonly canonical:boolean){
  this.group.add(this.standard.group,this.slatted.group);
 }
 update<P extends Point>(points:readonly P[],viewer:Point,battery:boolean,bases:ReadonlyMap<P,number>){
  // The fixture index already supplies nearest-first, track-cleared rows.
  // Both styles share the 24-bin cap and the same streamed paving contact.
  const candidates=battery?[]:points.slice(0,SMALL.capacity);
  const slatted=this.slatted.update(this.canonical?candidates.filter(isSlatted):[],viewer,battery,bases);
  const standard=this.standard.update(candidates.filter(p=>!slatted.has(p)),viewer,battery,bases);
  return new Set([...slatted,...standard]);
 }
 dispose(){
  this.standard.dispose();this.slatted.dispose();
  this.group.removeFromParent();
 }
}
