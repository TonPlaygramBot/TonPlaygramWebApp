import * as T from 'three';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import type {StreetDetailOptions} from '../tirana-street-detail/StreetDetailLayer';
import {MAPPED_PARKS,type MappedAmenity} from './mappedAmenitiesCore.mjs';
import {nearbyIndex} from '../tirana-street-life/streetModels.mjs';
import {PARK_FITTINGS} from './parkFittings.mjs';
import {finishParkEquipmentMaterial,parkGeometry,type ParkKit} from './parkEquipment';

type Site=MappedAmenity & {kit:ParkKit; yaw:number; radius:number; tint:number};
type Viewer={x:number;z:number};
const CAP=24;
const parks=new Map(MAPPED_PARKS.map(site=>[site.id,site]));
const tints=[0xfff3e4,0xe3eeff,0xffffff,0xffe3c6];

/** OSM supplies the boundaries. Positions are fitted offline to the game paths. */
export class MappedParkLife {
  readonly group=new T.Group();
  readonly sites:Site[]=[];
  private batches=new Map<ParkKit,T.InstancedMesh>();
  private material=finishParkEquipmentMaterial(new T.MeshStandardMaterial({vertexColors:true,roughness:.76}));
  private near:(viewer:Viewer,radius:number,limit:number)=>Site[];
  private matrix=new T.Matrix4();
  private color=new T.Color();
  private lastX=Infinity;
  private lastZ=Infinity;
  private battery?:boolean;
  private dead=false;
  private down?:import('./FixtureFall').Falls;
  private revision=0;
  setFalls(down?:import('./FixtureFall').Falls){
    if(this.down!==down||this.revision!==(down?.size??0)){
      this.down=down;this.revision=down?.size??0;this.lastX=Infinity;
    }
  }

  constructor(options:StreetDetailOptions={}){
    const blocked=options.track?ribbonExclusion(options.track):undefined;
    for(const [way,x,z,yaw,radius] of PARK_FITTINGS){
      const site=parks.get('way/'+way);
      if(!site||blocked?.(x,z,radius))continue;
      const kit=site.category==='park'?'bench':radius<2?'rocker':way%3===0?'swings':'lookout';
      this.sites.push({...site,x,z,yaw,radius,kit,tint:tints[way%tints.length]});
    }
    this.near=nearbyIndex(this.sites);
    this.group.name='Tirana:mapped-parks-and-playgrounds';
    this.group.userData={source:'OpenStreetMap',municipalReference:'https://tirana.al/artikull/kende-lojerash-ne-cdo-lagje',equipment:'Estimated arrangement within mapped boundaries',sites:this.sites.length};
  }

  private batch(kit:ParkKit){
    let mesh=this.batches.get(kit);
    if(!mesh){
      mesh=new T.InstancedMesh(parkGeometry(kit),this.material,CAP);
      mesh.name='Tirana · park · '+kit;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.raycast=()=>{};
      mesh.count=0;
      mesh.receiveShadow=true;
      this.batches.set(kit,mesh);
      this.group.add(mesh);
    }
    return mesh;
  }

  update(_seconds:number,viewer:Viewer,battery=false){
    if(this.dead)return;
    if(battery===this.battery&&Math.hypot(viewer.x-this.lastX,viewer.z-this.lastZ)<5)return;
    this.battery=battery;
    this.lastX=viewer.x;
    this.lastZ=viewer.z;
    for(const mesh of this.batches.values())mesh.count=0;
    for(const site of this.near(viewer,battery?160:360,battery?10:CAP)){
      const broken=site.kit==='bench' && this.down?.size && this.down.has('bench:'+site.id.slice(4));
      const mesh=this.batch(broken?'brokenBench':site.kit);
      mesh.setMatrixAt(mesh.count,this.matrix.makeRotationY(site.yaw).setPosition(site.x,0,site.z));
      mesh.setColorAt(mesh.count++,this.color.setHex(site.tint));
    }
    for(const mesh of this.batches.values()){
      mesh.visible=mesh.count>0;
      if(!mesh.visible)continue;
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
      mesh.castShadow=!battery;
      mesh.computeBoundingSphere();
    }
  }

  dispose(){
    if(this.dead)return;
    this.dead=true;
    for(const mesh of this.batches.values()){
      mesh.geometry.dispose();
      mesh.dispose();
    }
    this.batches.clear();
    this.material.dispose();
    this.group.clear();
    this.group.removeFromParent();
  }
}
