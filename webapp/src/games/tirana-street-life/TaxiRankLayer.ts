import * as T from 'three';
import { TAXI_RANKS, type TaxiRank } from './taxiRankData.mjs';
import { taxiBay, taxiPole } from './taxiGeometry';

type Point = { x:number; z:number };
type Blocked = (x:number,z:number,radius:number)=>boolean;
const MAX_POSTS=12, MAX_CARS=3;

/** Each accepted rank has a sign. A separate footprint test for the entire
 * marked bay allows a race to omit the car without losing a safe sign. */
export class TaxiRankLayer {
  readonly group=new T.Group();
  private posts?: T.InstancedMesh;
  private cars?: T.InstancedMesh;
  private readonly sites: readonly TaxiRank[];
  private readonly matrix=new T.Matrix4();
  private readonly material=new T.MeshStandardMaterial({
    vertexColors:true, side:T.DoubleSide, roughness:.43, metalness:.19
  });
  private dead=false;
  private lastKey='';

  constructor(blocked?:Blocked) {
    this.sites=blocked?TAXI_RANKS.flatMap(s=>{
      if(blocked(s.x,s.z,.46))return [];
      if(s.bay&&blocked(s.bay[0],s.bay[1],2.94))return [{...s,bay:undefined}];
      return [s];
    }):TAXI_RANKS;
    this.group.name='Tirana · mapped taxi ranks';
    this.group.visible=false;
    this.group.userData={source:'© OpenStreetMap contributors, ODbL-1.0',ranks:this.sites.length,
      bays:this.sites.filter(s=>s.bay).length};
  }

  private batch(car:boolean) {
    const m=new T.InstancedMesh(car?taxiBay():taxiPole(),this.material,car?MAX_CARS:MAX_POSTS);
    m.name=car?'Yellow city taxis':'Taxi stands';
    m.count=0;
    m.receiveShadow=true;
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.group.add(m);
    return m;
  }

  update(viewer:Point,battery=false) {
    if(this.dead)return;
    const range=battery?84:155, limit=battery?6:MAX_POSTS;
    // An offline check excludes the outer sloping apron. All ranks are
    // on the shared local plane, before CityRelief is applied.
    const near=this.sites.filter(s=>(s.x-viewer.x)**2+(s.z-viewer.z)**2<range**2);
    const sq=(s:Point)=>(s.x-viewer.x)**2+(s.z-viewer.z)**2;
    near.sort((a,b)=>sq(a)-sq(b));
    const visible=near.slice(0,limit);
    const key=(battery?'low':'full')+visible.map(s=>s.id).join(',');
    if(this.lastKey===key)return;
    this.lastKey=key;
    this.group.visible=visible.length>0;
    if(!visible.length)return;
    const posts=this.posts??=this.batch(false);
    posts.count=0;
    if(this.cars)this.cars.count=0;
    for(const site of visible) {
      const {x,z,yaw,bay}=site;
      posts.setMatrixAt(posts.count++,this.matrix.makeRotationY(yaw).setPosition(x,.03,z));
      if(!bay)continue;
      const cars=this.cars??=this.batch(true);
      if(cars.count<(battery?1:MAX_CARS))
        cars.setMatrixAt(cars.count++,this.matrix.makeRotationY(yaw).setPosition(bay[0],.095,bay[1]));
    }
    for(const batch of [posts,this.cars]){
      if(!batch)continue;
      batch.visible=batch.count>0;
      batch.castShadow=!battery;
      batch.instanceMatrix.needsUpdate=true;
      if(batch.visible)batch.computeBoundingSphere();
    }
  }
  retire(){this.dead=true;this.group.visible=false;}
  dispose(){
    this.retire();
    for(const batch of [this.posts,this.cars]){
      batch?.geometry.dispose();batch?.dispose();
    }
    this.material.dispose();this.group.clear();this.group.removeFromParent();
  }
}
