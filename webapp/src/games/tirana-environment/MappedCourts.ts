import * as T from 'three';
import {nearbyIndex} from '../tirana-street-life/streetModels.mjs';
import {COURTS,type Court} from './courtSites.mjs';
import {courtStyle,courtTexture,type CourtStyle} from './courtPaint';
import {courtKit,type Fitting} from './courtEquipment';

type Exclusion=(x:number,z:number,pad:number)=>boolean;
const LIMIT=18, LEVEL=.092;
const color=[0xffffff,0xfff2dc,0xedf7fc,0xf6eee5];

// Index whole rectangles once, including the margins used for grass and
// ornamental planting. Point checks remain local even inside large parks.
const cells=new Map<number,Array<{court:Court;c:number;s:number}>>();
const key=(x:number,z:number)=>x*4096+z;
for(const court of COURTS){
  const {x,z,w,d,yaw}=court,pad=Math.hypot(w,d)*.5+4;
  const site={court,c:Math.cos(yaw),s:Math.sin(yaw)};
  for(let i=Math.floor((x-pad)/32);i<=Math.floor((x+pad)/32);i++){
    for(let j=Math.floor((z-pad)/32);j<=Math.floor((z+pad)/32);j++){
      const k=key(i,j);
      if(!cells.has(k))cells.set(k,[]);
      cells.get(k)!.push(site);
    }
  }
}
export function overCourt(x:number,z:number,margin:number){
  return cells.get(key(Math.floor(x/32),Math.floor(z/32)))?.some(({court,c,s})=>{
    const a=x-court.x,b=z-court.z;
    return Math.abs(a*c-b*s)<=court.w/2+margin&&Math.abs(a*s+b*c)<=court.d/2+margin;
  })??false;
}

function courtFloor(){
  // Short side faces close the gap to the ground and share the top's trim.
  const g=new T.BoxGeometry(1,.15,1,8,1,16).translate(0,-.075,0);
  const p=g.getAttribute('position'),uv=g.getAttribute('uv');
  for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)+.5,.5-p.getZ(i));
  return g;
}

export class MappedCourts {
  readonly group=new T.Group();
  private readonly near:ReturnType<typeof nearbyIndex<Court>>;
  private floors=new Map<CourtStyle,T.InstancedMesh>();
  private kits=new Map<Fitting,T.InstancedMesh>();
  private surface?:T.BufferGeometry;
  private hardware=new T.MeshStandardMaterial({vertexColors:true,roughness:.72});
  private matrix=new T.Matrix4();
  private size=new T.Vector3();
  private tint=new T.Color();
  private x=Infinity;
  private z=Infinity;
  private battery?:boolean;
  private dead=false;

  constructor(blocked?:Exclusion){
    const sites=COURTS.filter(({x,z,w,d})=>!blocked?.(x,z,Math.hypot(w,d)*.5+.2));
    this.near=nearbyIndex(sites,128);
    this.group.name='Tirana · neighbourhood pitches';
    this.group.userData={source:'© OpenStreetMap contributors, ODbL',sites:sites.length};
  }

  private batch(name:string,geometry:T.BufferGeometry,material:T.Material,cap:number){
    const mesh=new T.InstancedMesh(geometry,material,cap);
    mesh.name='Tirana · '+name;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.raycast=()=>{};
    mesh.receiveShadow=true;
    mesh.count=0;
    this.group.add(mesh);
    return mesh;
  }

  private floor(site:Court){
    const style=courtStyle(site);
    let mesh=this.floors.get(style);
    if(!mesh){
      const material=new T.MeshStandardMaterial({map:courtTexture(style),roughness:.94});
      mesh=this.batch('pitch '+style,this.surface??=courtFloor(),material,LIMIT);
      this.floors.set(style,mesh);
    }
    this.matrix.makeRotationY(site.yaw).scale(this.size.set(site.w,1,site.d)).setPosition(site.x,LEVEL,site.z);
    mesh.setColorAt(mesh.count,this.tint.set(color[site.way%color.length]));
    mesh.setMatrixAt(mesh.count++,this.matrix);
  }

  private fitting(site:Court,kind:Fitting,offset:number,sx:number,sy=1,sz=1){
    let mesh=this.kits.get(kind);
    if(!mesh){
      mesh=this.batch(kind+' fittings',courtKit(kind),this.hardware,LIMIT*2);
      this.kits.set(kind,mesh);
    }
    const {x,z,yaw}=site;
    this.matrix.makeRotationY(yaw+(offset<0?Math.PI:0)).scale(this.size.set(sx,sy,sz))
      .setPosition(x+offset*Math.sin(yaw),LEVEL,z+offset*Math.cos(yaw));
    mesh.setMatrixAt(mesh.count++,this.matrix);
  }

  update(viewer:{x:number;z:number},battery=false){
    if(this.dead)return;
    const {x,z}=viewer;
    if(this.battery===battery&&(x-this.x)**2+(z-this.z)**2<16)return;
    this.x=x;this.z=z;this.battery=battery;
    for(const mesh of this.floors.values())mesh.count=0;
    for(const mesh of this.kits.values())mesh.count=0;
    for(const site of this.near(viewer,battery?170:340,battery?8:LIMIT)){
      this.floor(site);
      const {sport,w,d}=site;
      if(Math.hypot(x-site.x,z-site.z)>d/2+(battery?62:135))continue;
      if(sport==='soccer'){
        for(const sign of [-1,1])this.fitting(site,'goal',sign*.45*d,
          T.MathUtils.clamp(w*.048,.72,2.24),d>65?1.19:1,Math.min(2,d*.063));
      }else if(sport==='basketball'){
        for(const sign of [-1,1])this.fitting(site,'basket',sign*(d*.4375-.035*d),1);
      }else{
        this.fitting(site,sport==='tennis'?'tennis':'volley',0,w*.085);
      }
    }
    for(const mesh of [...this.floors.values(),...this.kits.values()]){
      mesh.visible=mesh.count>0;
      if(!mesh.visible)continue;
      if(mesh.material===this.hardware)mesh.castShadow=!battery;
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
      mesh.computeBoundingSphere();
    }
  }

  dispose(){
    if(this.dead)return;
    this.dead=true;
    this.surface?.dispose();
    for(const mesh of this.floors.values()){
      const material=mesh.material as T.MeshStandardMaterial;
      material.map?.dispose();material.dispose();mesh.dispose();
    }
    for(const mesh of this.kits.values()){mesh.geometry.dispose();mesh.dispose();}
    this.hardware.dispose();
    this.kits.clear();this.floors.clear();
    this.group.clear();this.group.removeFromParent();
  }
}
