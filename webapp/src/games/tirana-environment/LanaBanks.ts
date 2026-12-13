import * as T from 'three';
import {nearbyIndex} from '../tirana-street-life/streetModels.mjs';
import type {CanopyTree} from '../tirana-street-life/canopyRegistry.mjs';
import {LANA_PLANTS,LANA_VERGE,LANA_TRUNK_LEVELS} from './lanaBankData.mjs';
import {promenadeSeat,riverLantern,bankPatch} from './lanaBankModels';

type Viewer={x:number;z:number};
type Feature=Viewer&{yaw:number;y:number;seed:number};
type Veto=(x:number,z:number,pad:number)=>boolean;
const index=(items:Feature[])=>nearbyIndex(items,48);

type BankTree=CanopyTree&{baseOffset?:number};
const roots=new Map(LANA_TRUNK_LEVELS);
export function seatBankTrees(trees:readonly CanopyTree[]):BankTree[]{
  const out:BankTree[]=[];
  for(const tree of trees){
    const baseOffset=roots.get(tree.id);
    if(baseOffset!==null)out.push(baseOffset===undefined?tree:{...tree,baseOffset});
  }
  return out;
}

export const LANA_TREES:BankTree[]=LANA_VERGE.filter(([k])=>k==='tree').map(([,x,z,,id],i)=>{
  const seed=(i*797+831)%4831;
  return {id:id||'lana-verge/'+i,x,z,seed,baseOffset:-.065,shape:seed%3?'upright':'umbrella',height:7.6+seed%8*.52,
    crown:4.56+seed%5*.41,zone:'lana-verge',accuracy:id?'mapped':'inferred bank planting',speciesAccuracy:'generic-canopy'};
});

function makePool(){
  const painted=new T.MeshStandardMaterial({vertexColors:true,roughness:.77});
  const leaves=new T.MeshStandardMaterial({vertexColors:true,roughness:.94,side:T.DoubleSide});
  const lamp=new T.MeshStandardMaterial({color:0xfff2d6,emissive:0xffd296,emissiveIntensity:0,roughness:.35});
  const batch=(name:string,geo:T.BufferGeometry,material:T.MeshStandardMaterial,n:number)=>{
    const mesh=new T.InstancedMesh(geo,material,n);
    mesh.name=name;mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    return mesh;
  };
  const seats=batch('Lana · timber and steel benches',promenadeSeat(),painted,10);
  const lamps=batch('Lana · riverside lamps',riverLantern(),painted,14);
  const lenses=batch('Lana · opal glass',new T.CylinderGeometry(.201,.105,.34,12).translate(0,4.278,0),lamp,14);
  const shrubs=batch('Lana · broadleaf shrubs',bankPatch(true),leaves,36);
  const grass=batch('Lana · meadow clumps',bankPatch(false),leaves,60);
  seats.castShadow=lamps.castShadow=true;
  return {seats,lamps,lenses,grass,shrubs,lamp,materials:[painted,leaves,lamp],meshes:[seats,lamps,lenses,grass,shrubs]};
}

export class LanaBanks {
  readonly group=new T.Group();
  private readonly seats:ReturnType<typeof index>;
  private readonly lamps:ReturnType<typeof index>;
  private readonly plantings:ReturnType<typeof index>;
  private pool?:ReturnType<typeof makePool>;
  private matrix=new T.Matrix4();
  private scale=new T.Vector3();
  private tint=new T.Color();
  private last=-Infinity;
  private previous?:boolean;
  private dead=false;

  constructor(blocked?:Veto){
    this.group.name='Tirana · banks of the Lana';
    this.group.visible=false;
    const furniture=(kind:string)=>index(LANA_VERGE.filter(([k,x,z])=>k===kind&&!blocked?.(x,z,1.4))
      .map(([,x,z,yaw])=>({x,z,yaw,y:0,seed:0})));
    this.seats=furniture('bench');this.lamps=furniture('lamp');
    this.plantings=index(LANA_PLANTS.filter(([x,z])=>!blocked?.(x,z,1.72)).map(([x,z,y,yaw,seed])=>({x,z,y,yaw,seed})));
  }
  update(time:number,p?:Viewer,battery=false,night=0){
    if(this.dead||!p)return;
    const intensity=Math.min(1,Math.max(0,night))*3.6;
    if(this.pool)this.pool.lamp.emissiveIntensity=intensity;
    if(this.previous===battery&&time>=this.last&&time-this.last<.23)return;
    this.previous=battery;this.last=time;
    const seats=this.seats(p,battery?58:122,battery?5:10),lamps=this.lamps(p,battery?100:186,battery?7:14);
    const plants=this.plantings(p,battery?61:124,battery?46:96);
    this.group.visible=!!(seats.length+lamps.length+plants.length);
    if(!this.group.visible)return;
    if(!this.pool){this.pool=makePool();this.group.add(...this.pool.meshes);}
    const pool=this.pool;
    pool.lamp.emissiveIntensity=intensity;
    for(const mesh of pool.meshes)mesh.count=0;
    const add=(mesh:T.InstancedMesh,s:Feature,x=1,y=1)=>{
      this.matrix.makeRotationY(s.yaw).scale(this.scale.set(x,y,1)).setPosition(s.x,s.y,s.z);
      mesh.setMatrixAt(mesh.count++,this.matrix);
    };
    for(const seat of seats)add(pool.seats,seat);
    for(const lamp of lamps){add(pool.lamps,lamp);add(pool.lenses,lamp);}
    for(const s of plants){
      const bush=s.seed%5<2&&pool.shrubs.count<(battery?15:36);
      const mesh=bush?pool.shrubs:pool.grass;
      if(mesh.count>=(bush?36:60))continue;
      // Vary the width along the tangent so leaves remain rooted in the slope.
      const width=.65+(s.seed%13)*.04;
      add(mesh,s,width,.86+(s.seed%7)*.039);
      mesh.setColorAt(mesh.count-1,this.tint.setRGB(.87+(s.seed%15)*.021,.83+(s.seed%11)*.032,.76+(s.seed%9)*.036));
    }
    for(const mesh of pool.meshes){
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    }
  }
  retire(){this.dead=true;this.group.visible=false;}
  dispose(){
    this.retire();this.group.removeFromParent();this.group.clear();
    if(this.pool){
      for(const m of this.pool.meshes){m.dispose();m.geometry.dispose();}
      for(const m of this.pool.materials)m.dispose();
      this.pool=undefined;
    }
  }
}
