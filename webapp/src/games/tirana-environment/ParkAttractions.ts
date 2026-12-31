import * as T from 'three';
import {RiniaGardens} from './RiniaGardens';
import {DurresGardens} from './DurresGardens';
import {OperaFountain,operaPond} from './OperaFountain';
import {RiniaFountain} from '../tirana-city-source/RiniaFountain';
import {LANDMARK_DATA} from '../tirana-city-source/landmarkData.mjs';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import type {StreetDetailOptions} from '../tirana-street-detail/StreetDetailLayer';
import {MappedParkLife} from './MappedParkLife';
import {FrasheriParkDetails} from './FrasheriParkDetails';
import {CathedralRailings} from './CathedralRailings';
import {EtcCorridorDetails} from './EtcCorridorDetails';
import type {WORLD} from '../tiranastreets/shared/world.mjs';

// UrbanJunctionDetails owns Karl Topia across the two games.
export {karlTopiaIsland} from '../tirana-landmarks/junctionLandmarks.mjs';

/** Race-only exclusion affects whole furnishings, never shared map footprints. */
export type ParkAttractionOptions = {riniaWaterFinish?:boolean;riniaSeatFlags?:boolean};
export class ParkAttractions {
 readonly group=new T.Group();
 readonly parks:MappedParkLife;
 readonly durres:DurresGardens;
 readonly rinia:RiniaGardens;
 readonly etcCorridor:EtcCorridorDetails;
 readonly frasheri:FrasheriParkDetails;
 readonly cathedralRailings:CathedralRailings;
 private fountain?:RiniaFountain;
 private opera?:OperaFountain;
 private dead=false;
 constructor(world:typeof WORLD,options:StreetDetailOptions&ParkAttractionOptions={}){
  const blocked=options.track?ribbonExclusion(options.track):undefined;
  this.parks=new MappedParkLife(options);
  this.durres=new DurresGardens(blocked);
  this.rinia=new RiniaGardens(blocked,options.riniaSeatFlags);
  this.etcCorridor=new EtcCorridorDetails(world,options);
  this.frasheri=new FrasheriParkDetails(world,options);
  this.cathedralRailings=new CathedralRailings(options);
  const source=LANDMARK_DATA.fountain;
  const points=[...source.p,...source.jets.map(j=>j.p)];
  const x=points.reduce((sum,p)=>sum+p[0],0)/points.length;
  const z=points.reduce((sum,p)=>sum+p[1],0)/points.length;
  const radius=Math.max(...points.map(p=>Math.hypot(p[0]-x,p[1]-z)))+2;
  // Do not just set visibility once: the fountain updates its own visibility.
  if(!blocked?.(x,z,radius))this.fountain=new RiniaFountain(options.riniaWaterFinish,options.careerDetail);
  const pond=operaPond(world,blocked);
  if(pond){
   this.opera=new OperaFountain(pond);
   this.group.add(this.opera.group);
  }
  this.group.name='Tirana:mapped-park-attractions';
  this.group.add(this.rinia.group,this.durres.group,this.parks.group,this.etcCorridor.group,this.frasheri.group,this.cathedralRailings.group);
  if(this.fountain)this.group.add(this.fountain.group);
 }
 update(seconds:number,viewer?:{x:number;z:number},battery=false){
  if(this.dead)return;
  this.fountain?.update(seconds,viewer,battery);
  this.opera?.update(seconds,viewer,battery);
  if(!viewer)return;
  this.durres.update(seconds,viewer,battery);
  this.rinia.update(viewer,battery);
  this.parks.update(seconds,viewer,battery);
  this.etcCorridor.update(viewer,battery);
  this.frasheri.update(viewer,battery);
  this.cathedralRailings.update(viewer,battery);
 }
 retire(){}
 dispose(){
  if(this.dead)return;
  this.dead=true;
  this.durres.dispose();
  this.rinia.dispose();
  this.parks.dispose();
  this.etcCorridor.dispose();
  this.frasheri.dispose();
  this.cathedralRailings.dispose();
  this.fountain?.dispose();
  this.opera?.dispose();
  this.group.removeFromParent();
  this.group.clear();
 }
}
