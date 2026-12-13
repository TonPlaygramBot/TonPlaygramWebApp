import * as T from 'three';
import {bounds,distance,hash,spatialIndex} from '../tirana-city-completion/placementCore.mjs';
import type {Ribbon} from '../tirana-city-completion/GroundBays';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import {windowRows} from '../tirana-neighbourhood/buildingAppearance';
import {cityFacadeCharacter} from '../tirana-neighbourhood/districtFacadeCharacter.mjs';
import {regionalWindowBayDimensions} from '../tirana-neighbourhood/wallWindows.mjs';
import {facadeEdges,type FacadeEdge} from './sourceCore.mjs';
import {CIVIC_EXTERIORS,type CivicStyle} from './CivicExteriorSites';
import {classroomBay,nurseryLandscape} from './CivicExteriorKit';

type Shell={id:string;p:number[][];h:number;neighbourhood?:boolean;roofHeight?:number;tags?:Record<string,string>};
type Mount={x:number;y:number;z:number;w:number;h:number;d:number;colour:number};
type Face={edge:FacadeEdge;id:string;blocks:Mount[];windows:Mount[];pictures:Mount[]};
const paint={
  school:[0xaf4932,0x366975,0xbd673c,0x31695c],
  kindergarten:[0xc2503d,0xf0ae35,0x217b81,0x53976e],
  university:[0xab9680,0xae845c,0xaf5836,0x99806e],
  civic:[0x988776,0x8d938f,0x748288,0x937d6d]
};
const stone=0xded5c3,baseStone=0x928777,sand=0xc2af96;

/** Place bands and classroom reveals against existing, resolved shell walls.
 * The central legacy renderer already has deep ledges and its own glazing.
 * It gets only a narrow stone crown and foot. No extra doors or floors. */
export function civicFaces(b:Shell,style:CivicStyle,blocked?:Ribbon):Face[]{
  const wall=b.h-(b.roofHeight||0);
  if(!Number.isFinite(wall)||wall<3)return [];
  const edges=facadeEdges(b.p);
  if(!edges.length)return [];
  const longest=edges.reduce((a,c)=>a.length>c.length?a:c);
  const base=buildingGround(b),seed=hash(String(b.id));
  const rows=windowRows(b);
  const profile=cityFacadeCharacter(b);
  const palette=paint[style],accent=palette[seed%palette.length];
  const faces:Face[]=[];
  for(const edge of edges){
    const L=edge.length;
    if(L<4)continue;
    if(blocked){
      const samples=Math.ceil(L);
      let over=false;
      for(let i=0;i<=samples;i++){
        const u=(i/samples-.5)*L;
        if(blocked(edge.x+edge.nz*u+edge.nx*.16,edge.z-edge.nx*u+edge.nz*.16,.56)){over=true;break;}
      }
      if(over)continue;
    }
    const blocks:Mount[]=[],windows:Mount[]=[],pictures:Mount[]=[];
    function add(x:number,y:number,z:number,w:number,h:number,d:number,colour:number,items=blocks){
      items.push({x,y:y+base,z,w,h,d,colour});
    }
    faces.push({id:b.id,edge,blocks,windows,pictures});
    // Recess the courses at corners so they never extend beyond the edge.
    const width=L-.19;
    add(0,wall-.13,.061,width,.22,.135,stone);
    add(0,wall-.235,.093,width,.055,.17,accent);
    const hasDoor=edge===longest&&L>5&&b.neighbourhood;
    const foot=(width-(hasDoor?2.88:0))/(hasDoor?2:1);
    const centre=hasDoor?(width-foot)/2:0;
    for(const x of hasDoor?[-centre,centre]:[0]){
      add(x,.24,.047,foot,.46,.095,baseStone);
      add(x,.49,.065,foot,.065,.147,sand);
    }
    if(!b.neighbourhood)continue;
    const {columns}=regionalWindowBayDimensions(L,profile);
    if(!columns)continue;
    const pitch=L/columns;
    const w=Math.min(style==='civic'?2.03:2.52,pitch-1.02);
    const nursery=style==='kindergarten',academic=style==='university';
    const pier=(x:number,tint:number)=>{
      const panel=nursery?.66:academic?.47:style==='civic'?.38:.32;
      add(x,wall/2+.128,.049,panel,wall-.78,.117,tint);
      // Light and shade at exposed edges of a pilaster, including a
      // compact capital and base on the more formal institutional styles.
      if(academic||style==='civic'){
        add(x,wall/2+.128,.12,panel*.67,wall-.78,.075,stone);
        for(const y of [.66,wall-.4])add(x,y,.121,panel+.18,.229,.193,stone);
      }else if(!nursery){
        add(x+panel*.46,wall/2+.128,.118,.057,wall-.78,.073,sand);
      }
      if(nursery){
        const size=Math.min(1.21,pitch-w-.19);
        add(x,1.56,0,size,size*1.32,1,0xffffff,pictures);
      }
    };
    // The longest wall already has a Blender doorway. Leave its threshold,
    // surround and canopy unobstructed even with an even number of columns.
    for(let j=1;j<columns;j++){
      const x=pitch*j-L/2;
      if(hasDoor&&Math.abs(x)<2.14)continue;
      const tint=nursery?palette[(seed+j)%4]:accent;
      pier(x,tint);
      if(style==='school'&&(seed+j)%3===1){
        add(x-.25,wall/2+.128,.054,.088,wall-.78,.12,0xe2a03e);
      }
    }
    for(const side of [-1,1])add(side*(L/2-.279),wall/2+.128,.053,.29,wall-.78,.12,accent);
    for(const [floor,row] of rows.entries()){
      const h=Math.min(row.height,2*(wall-row.y-.29),2*(row.y-.55));
      if(h<.91)continue;
      if(row.y>3.9){
        add(0,row.y-h*.5-.305,.084,width,.17,.177,academic?stone:sand);
        add(0,row.y-h*.5-.39,.103,width,.057,.198,accent);
      }
      for(let j=0;j<columns;j++){
        let x=pitch*(j+.5)-L/2,span=w;
        if(hasDoor&&row.y-h*.5<2.8&&Math.abs(x)<w*.5+1.46){
          // Odd pitches have a central pane behind the door. On even
          // pitches taper both adjacent frames to retain the original glass.
          const outer=Math.abs(x)+w*.5;
          span=outer-1.46;
          if(span<.9)continue;
          x=Math.sign(x)*(outer-span*.5);
        }
        const light=(seed+17*j+floor)%7;
        const tint=light<2?0xe3e5e5:light<4?0xfff6eb:0xffffff;
        add(x,row.y,0,span/2.4,h/1.7,1,tint,windows);
        if(!nursery&&light===0){
          // Rolled linen blind in the upper pane, behind the frame.
          add(x,row.y+h*.347,.17,span*.89,h*.133,.007,0xd4c5b0);
        }
      }
    }
  }
  return faces;
}

function batch(group:T.Group,name:string,g:T.BufferGeometry,limit:number){
  const material=new T.MeshStandardMaterial({vertexColors:g.hasAttribute('color'),roughness:.78});
  const mesh=new T.InstancedMesh(g,material,limit);
  mesh.name=name;mesh.count=0;mesh.visible=false;mesh.receiveShadow=true;mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  group.add(mesh);
  return mesh;
}

/** Three bounded draw calls shared across all nearby campus buildings. */
export class CivicExteriorLayer {
  private readonly beams;
  private readonly windows;
  private readonly murals;
  private readonly pose=new T.Object3D();
  private readonly colour=new T.Color();
  private readonly near:ReturnType<typeof spatialIndex>;
  private readonly cache=new Map<Shell,Face[]>();
  private readonly dressed=new Map<string,FacadeEdge[]>();
  private disposed=false;
  constructor(group:T.Group,buildings:readonly Shell[],private ribbon?:Ribbon){
    const civic=buildings.filter(b=>CIVIC_EXTERIORS.has(String(b.id)));
    this.near=spatialIndex(civic,b=>bounds(b.p));
    this.beams=batch(group,'Civic · masonry and pilasters',new T.BoxGeometry(),1500);
    this.windows=batch(group,'Civic · transom bays',classroomBay(),350);
    this.murals=batch(group,'Civic · nursery hills',nurseryLandscape(),68);
  }
  // Keep the previous Blender window everywhere the close-up budget,
  // legacy facade or race ribbon prevented the wall from being dressed.
  replacesWindow(id:string,p:{x:number;z:number}){
    return this.dressed.get(String(id))?.some(e=>distance([p.x,p.z],e.a,e.b)<.01)??false;
  }
  update(viewer:{x:number;z:number},battery=false){
    if(this.disposed)return;
    this.dressed.clear();
    const batches=[this.beams,this.windows,this.murals];
    for(const mesh of batches)mesh.count=0;
    const radius=battery?79:137;
    const ranked:{face:Face;range:number}[]=[];
    for(const b of this.near(viewer.x,viewer.z,radius)){
      let faces=this.cache.get(b);
      if(!faces){
        faces=civicFaces(b,CIVIC_EXTERIORS.get(String(b.id))!,this.ribbon);
        if(this.cache.size>=64)this.cache.delete(this.cache.keys().next().value!);
        this.cache.set(b,faces);
      }
      for(const face of faces){
        const range=distance([viewer.x,viewer.z],face.edge.a,face.edge.b);
        if(range<radius)ranked.push({face,range});
      }
    }
    ranked.sort((a,b)=>a.range-b.range);
    const scale=battery?.4:1;
    for(const {face} of ranked){
      const {edge:e,id,windows,blocks,pictures}=face;
      const parts=[blocks,windows,pictures];
      if(batches.some((m,i)=>m.count+parts[i].length>m.instanceMatrix.count*scale))continue;
      if(windows.length){
        if(!this.dressed.has(id))this.dressed.set(id,[]);
        this.dressed.get(id)!.push(e);
      }
      this.pose.rotation.set(0,e.yaw,0);
      for(const [i,mesh] of batches.entries()){
        for(const p of parts[i]){
          this.pose.position.set(e.x+e.nz*p.x+e.nx*p.z,p.y,e.z-e.nx*p.x+e.nz*p.z);
          this.pose.scale.set(p.w,p.h,p.d);this.pose.updateMatrix();
          mesh.setColorAt(mesh.count,this.colour.setHex(p.colour));
          mesh.setMatrixAt(mesh.count++,this.pose.matrix);
        }
      }
    }
    for(const mesh of batches){
      mesh.visible=mesh.count>0;
      if(!mesh.visible)continue;
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    }
  }
  dispose(){
    if(this.disposed)return;
    this.disposed=true;
    for(const m of [this.beams,this.windows,this.murals]){
      m.removeFromParent();m.dispose();m.geometry.dispose();m.material.dispose();
    }
    this.dressed.clear();this.cache.clear();
  }
}
