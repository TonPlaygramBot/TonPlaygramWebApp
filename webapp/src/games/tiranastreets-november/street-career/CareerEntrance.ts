import {finishLobbyGlass} from './LobbyGlass';
import * as T from 'three';
import {CityAssetLoader} from '../CityAssetLoader';
import {INTERNATIONAL_HOTEL_WAY} from '../../tirana-city-source/internationalHotelVolumes.mjs';

const asset='/assets/tirana-streets/career-square/hotel-entrance.glb';
const loadEntrance=async (signal:AbortSignal)=>{
  // Only requested after entry and within the hotel's approach band. Use the
  // next free lane before distant props, without cancelling in-flight models.
  const loader=new CityAssetLoader(signal,'nearby');
  // Texture-free Meshopt GLB. No KTX2 transcoder or material ownership shared with the shell.
  try{return (await loader.loadAsync(asset)).scene;}
  finally{loader.dispose();}
};

function release(root:T.Group){
  root.removeFromParent();
  const materials=new Set<T.Material>();
  root.traverse(o=>{
    if(!(o instanceof T.Mesh))return;
    o.geometry.dispose();
    for(const mat of Array.isArray(o.material)?o.material:[o.material])materials.add(mat);
  });
  materials.forEach(m=>m.dispose());
}

/** A detail LOD, never a second building or collision owner. Entering and
 * leaving use separate radii so reversing at the cutoff does not churn GLBs. */
export class CareerEntrance {
  private readonly owner?:T.Object3D;
  private pending?:AbortController;
  private group?:T.Group;
  private glass?:T.MeshStandardMaterial;
  private failed=false;
  private disposed=false;
  constructor(facades:T.Group,private readonly load=loadEntrance){
    this.owner=facades.children.find(o=>o.userData.osmWay===INTERNATIONAL_HOTEL_WAY &&
      o.children.some(m=>m instanceof T.Mesh && m.material.userData.internationalHotelGlazing));
  }
  update(camera:{x:number;z:number},battery:boolean,night:number){
    if(!this.owner||this.disposed)return;
    const distance=Math.hypot(camera.x+18.285,camera.z+236.75);
    const near=battery?72:120;
    if(distance>near+60){
      this.clear();
      this.failed=false;
      return;
    }
    if(this.group){
      this.group.visible=distance<=near;
      if(this.glass)this.glass.emissiveIntensity=.025+.26*T.MathUtils.clamp(night,0,1);
    }else if(distance<near+32 && !this.pending && !this.failed){
      const controller=this.pending=new AbortController();
      void this.load(controller.signal).then(group=>{
        if(this.pending!==controller||controller.signal.aborted){
          release(group);
          return;
        }
        const {owner,tileOriginXZ}=group.userData;
        const pane=group.getObjectByName('Lobby-glass');
        if(owner!==INTERNATIONAL_HOTEL_WAY||tileOriginXZ?.[0]!==-500||tileOriginXZ?.[1]!==-500||
           !(pane instanceof T.Mesh)||!(pane.material instanceof T.MeshStandardMaterial)){
          release(group);
          this.failed=true;
          return;
        }
        this.glass=pane.material;
        finishLobbyGlass(pane.material);
        this.glass.emissive.setHex(0xffcd89);
        group.name='Career-hotel-entrance';
        group.position.set(tileOriginXZ[0],0,tileOriginXZ[1]);
        group.visible=false;
        group.traverse(o=>{if(o instanceof T.Mesh)o.receiveShadow=true;});
        this.group=group;
        this.owner!.add(group);
      }).catch(()=>{
        if(!controller.signal.aborted)this.failed=true;
      }).finally(()=>{if(this.pending===controller)this.pending=undefined;});
    }
  }
  private clear(){
    this.pending?.abort();
    this.pending=undefined;
    if(this.group)release(this.group);
    this.group=undefined;
    this.glass=undefined;
  }
  dispose(){
    this.disposed=true;
    this.clear();
  }
}
