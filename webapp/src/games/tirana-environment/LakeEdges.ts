import * as T from 'three';
import {nearbyIndex} from '../tirana-street-life/streetModels.mjs';
import {MARGINS} from './lakeMargins.mjs';
import {PIERS,WETLANDS,type LakeSite} from './parkLakeSites.mjs';
import {pierGeometry,rushGeometry,stoneGeometry} from './lakeKits';

type Viewer={x:number;z:number};
type Exclusion=(x:number,z:number,pad:number)=>boolean;
type Deck={site:LakeSite;x:number;z:number;mesh?:T.Mesh};
const LIMIT=64;
const seasonal=WETLANDS.find(s=>s.seasonal)?.way;
const palettes=[[0xfff9e8,0xddebff,0xf4e7d5],[0xffefd5,0xf5ffde,0xebebaa]];
const sites=MARGINS.map(([way,x,z],i)=>({way,x,z,i}));

/** Shore detail is visual only. The racing ribbon takes precedence. */
export class LakeEdges {
  readonly group=new T.Group();
  private decks:Deck[]=[];
  private bed?:T.InstancedMesh;
  private timber=new T.MeshStandardMaterial({vertexColors:true,roughness:.79});
  private near:ReturnType<typeof nearbyIndex<typeof sites[number]>>;
  private clock={value:0};
  private matrix=new T.Matrix4();
  private tint=new T.Color();
  private size=new T.Vector3();
  private lastX=Infinity;
  private lastZ=Infinity;
  private battery?:boolean;

  constructor(private large:boolean,private level:number,blocked?:Exclusion){
    this.group.name='Tirana:lake margins';
    if(large)for(const site of PIERS){
      const x=site.ring.reduce((n,p)=>n+p[0],0)/site.ring.length;
      const z=site.ring.reduce((n,p)=>n+p[1],0)/site.ring.length;
      const radius=Math.max(...site.ring.map(([a,b])=>Math.hypot(a-x,b-z)));
      if(!blocked?.(x,z,radius+.15))this.decks.push({site,x,z});
    }
    const points=sites.filter(p=>(p.way!==466431832)===large&&!blocked?.(p.x,p.z,1.2));
    this.near=nearbyIndex(points);
    this.group.userData={eligible:points.length,decks:this.decks.length};
  }

  private batch(){
    const material=new T.MeshStandardMaterial({
      vertexColors:true,roughness:.85,side:this.large?T.DoubleSide:T.FrontSide
    });
    if(this.large){
      material.customProgramCacheKey=()=> 'tirana-rush-breeze-1';
      material.onBeforeCompile=shader=>{
        shader.uniforms.breeze=this.clock;
        shader.vertexShader='uniform float breeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          float wave=sin(breeze+dot(instanceMatrix[3].xz,vec2(.28,.36)));
          transformed.xz+=vec2(.056,.034)*wave*position.y*position.y;`);
      };
    }
    const mesh=new T.InstancedMesh(this.large?rushGeometry():stoneGeometry(),material,LIMIT);
    mesh.name=this.large?'Wetland rushes':'Shore stones';
    mesh.receiveShadow=true;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.count=0;
    mesh.raycast=()=>{};
    this.group.add(mesh);
    return mesh;
  }

  update({x,z}:Viewer,seconds:number,battery:boolean){
    this.clock.value=battery?0:seconds*1.3;
    if(this.battery===battery&&(x-this.lastX)**2+(z-this.lastZ)**2<5)return;
    this.lastX=x;
    this.lastZ=z;
    this.battery=battery;
    for(const deck of this.decks){
      const show=Math.hypot(x-deck.x,z-deck.z)<(battery?98:195);
      if(show&&!deck.mesh){
        const mesh=deck.mesh=new T.Mesh(pierGeometry(deck.site),this.timber);
        mesh.receiveShadow=true;
        mesh.raycast=()=>{};
        mesh.name=deck.site.way===668630372?'Moli Henry Dunant':'Ponton';
        mesh.userData.source='way/'+deck.site.way;
        this.group.add(mesh);
      }
      if(deck.mesh)deck.mesh.visible=show;
    }
    const points=this.near({x,z},battery?38:82,battery?20:LIMIT);
    if(!points.length&&!this.bed)return;
    const mesh=this.bed??=this.batch();
    mesh.visible=points.length>0;
    mesh.count=0;
    if(!mesh.visible)return;
    const palette=palettes[Number(this.large)];
    for(const p of points){
      const spread=.86+(p.i%7)*.042,height=(.79+(p.i%9)*.052)*(p.way===seasonal?.72:1);
      this.matrix.makeRotationY(p.i*2.4).scale(this.size.set(spread,height,spread)).setPosition(p.x,this.level,p.z);
      mesh.setMatrixAt(mesh.count,this.matrix);
      mesh.setColorAt(mesh.count++,this.tint.setHex(palette[p.i%palette.length]));
    }
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    mesh.computeBoundingSphere();
  }

  dispose(){
    for(const deck of this.decks)deck.mesh?.geometry.dispose();
    this.timber.dispose();
    const mesh=this.bed;
    if(mesh){
      mesh.dispose();mesh.geometry.dispose();(mesh.material as T.Material).dispose();
    }
    this.group.clear();
    this.group.removeFromParent();
  }
}
