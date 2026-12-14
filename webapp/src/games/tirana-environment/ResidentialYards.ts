import * as T from 'three';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {WALL_CELL, wallVisibleKeys} from './perimeterWallCore.mjs';
import {hash} from '../tirana-city-completion/placementCore.mjs';
import {roofGeometry,terracotta,type HouseShell,type RoofSite} from './yardRoofs';
import {yardMaterial} from './yardMaterial';
import {paintEntrance,type YardBuilding} from './yardEntrance';
import {appendWindowFront} from './yardScreens';
import {createYardGarden} from './yardGarden';
import {appendGateArbour} from './gateArbour';
import {paintYard} from './YardArt';
import {yardGateGeometry} from './yardGateArt';
import {RESIDENTIAL_YARD_ROWS} from './residentialYardData.mjs';

type YardHouse = HouseShell & YardBuilding;
type Row = readonly number[];
type Exclusion = (x:number,z:number,pad:number)=>boolean;
type Block = {x:number;z:number;rows:Row[]};
type Loaded = {block:Block; near:boolean; mesh:T.InstancedMesh|null};
const streamLimit = 2;
const stride = 9;
const leafWidth = 1.05;
type Box = Parameters<typeof paintYard>[2];

// Linear multipliers on the original dark iron. Both leaves use one seeded
// grey, weathered teal or oxblood enamel in the near and distant meshes.
const gatePaint = [
  new T.Color(1.25,.93,.86),
  new T.Color(.68,1.17,1.32),
  new T.Color(2.25,.54,.47)
];

function gateMaterial(){
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.68,metalness:.14});
  material.customProgramCacheKey=()=>'tirana-folded-gate-v1';
  material.onBeforeCompile=shader=>{
    // Three has already multiplied by instanceColor. Restore the original
    // vertex colours on the stone pier, rain cap and brass hardware.
    shader.vertexShader='attribute float enamel;\n'+shader.vertexShader.replace(
      '#include <color_vertex>',
      '#include <color_vertex>\n vColor.xyz=mix(color.xyz,vColor.xyz,enamel);'
    );
  };
  return material;
}

// Treat all sides as one object. Streaming by each edge's midpoint made
// the front gate change detail before the adjoining return walls.
function indexYards(rows: readonly Row[], extraRows:readonly Row[]) {
  const blocks = new Map<string,Block>();
  const homes = new Map<number,Block>();
  for (const source of [rows,extraRows]) for (const row of source) {
    const [ax,az,bx,bz,,,,seed] = row;
    let block = homes.get(seed);
    if (!block) {
      const i = Math.floor((ax+bx)*.5/WALL_CELL);
      const j = Math.floor((az+bz)*.5/WALL_CELL);
      const key = i+':'+j;
      block = blocks.get(key);
      if (!block) {
        block = {x:i*WALL_CELL,z:j*WALL_CELL,rows:[]};
        blocks.set(key,block);
      }
      homes.set(seed,block);
    }
    block.rows.push(row);
  }
  return blocks;
}

// The compiler checks both worlds and all stock tracks. Recheck locally
// for the actual ribbon, including custom ones, only as a block streams in.
function cutsTrack([ax,az,bx,bz,,,gate,,dx=0,dz=0]:Row, excluded:Exclusion) {
  const n = Math.ceil(Math.hypot(bx-ax,bz-az));
  const pad = gate ? 1.36 : .7; // half the sample step plus the full trim reach
  for (let i=0;i<=n;i++) {
    if (excluded(ax+(bx-ax)*i/n,az+(bz-az)*i/n,pad)) return true;
  }
  const steps=Math.ceil(Math.hypot(dx,dz));
  for (let i=1;i<=steps;i++)
    if (excluded((ax+bx)*.5+dx*i/steps,(az+bz)*.5+dz*i/steps,1.03)) return true;
  return false;
}

// CityRelief lifts each vertex after instancing. Subdivide long horizontal
// plinths and rails so their ends follow the same grade as the intervening
// uprights without adding duplicate decorative posts at artificial seams.
function onGrade(box:Box):Box {
  return (x,y,z,w,h,d,yaw,color,roll=0)=>{
    if (w<=3 || roll) return box(x,y,z,w,h,d,yaw,color,roll);
    const n=Math.ceil(w/3), step=w/n;
    const ux=Math.cos(yaw), uz=-Math.sin(yaw);
    for(let i=0;i<n;i++){
      const along=(i+.5)*step-w*.5;
      box(x+ux*along,y,z+uz*along,step,h,d,yaw,color);
    }
  };
}

// Compact entrances have no inward swing room. Each folded leaf sits
// entirely on its own flank, with the pier facing the clear opening.
function paintBoundary(row:Row, near:boolean, box:Box, gates:Row[]) {
  const [ax,az,bx,bz,height,style,gap,seed]=row;
  if (!gap) return paintYard(row,near,box);
  const length=Math.hypot(bx-ax,bz-az);
  const flank=(length-gap)/2;
  if (!(gap>0 && flank>=leafWidth && height>=.8 && Number.isFinite(length+height+seed))) return;
  gates.push(row);
  // Let the end post of the painted wall meet the iron stile. The short
  // gate-only rows reserve the full span for the folded panels.
  const run=flank-leafWidth+.027;
  if(run<.7){
    // The masonry between the existing corner and the folded leaf can
    // be too narrow for a regular panel. Keep the cut stone on its flank.
    if(run<.08)return;
    const t=run*.5/length,yaw=Math.atan2(az-bz,bx-ax);
    for(const u of [t,1-t]){
      const x=ax+u*(bx-ax),z=az+u*(bz-az);
      box(x,(height-.07)/2,z,run,height-.07,.23,yaw,0xe5d3b8);
      box(x,height-.035,z,run,.07,.261,yaw,0xbfa989);
    }
    return;
  }
  const dx=(bx-ax)*run/length, dz=(bz-az)*run/length;
  paintYard([ax,az,ax+dx,az+dz,height,style,0,seed],near,box);
  paintYard([bx-dx,bz-dz,bx,bz,height,style,0,seed],near,box);
}

function distance(block:Block,x:number,z:number) {
  return Math.hypot(Math.max(block.x-x,0,x-block.x-WALL_CELL), Math.max(block.z-z,0,z-block.z-WALL_CELL));
}

/** Visual scenery in the shared city metre frame. No changes to routing or player physics. */
export class ResidentialYards {
  readonly group = new T.Group();
  private readonly geometry = new T.BoxGeometry();
  private readonly material = yardMaterial();
  private readonly roof = terracotta();
  private readonly shrubs = new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.94});
  private readonly gateUnits=new Map<boolean,T.BufferGeometry>();
  private readonly gateFinish=gateMaterial();
  private readonly homes = new Map<number,YardHouse>();
  private readonly loaded = new Map<string,Loaded>();
  private readonly cells:ReturnType<typeof indexYards>;
  private readonly probe = new T.Object3D();
  private readonly tint = new T.Color();
  private readonly scratch:number[] = [];
  private retired = false;
  private pending = true;
  private lastX = Infinity;
  private lastZ = Infinity;
  private battery = false;

  constructor(private readonly excluded?:Exclusion, rows:readonly Row[]=RESIDENTIAL_YARD_ROWS,
    buildings:readonly YardHouse[]=[], extraRows:readonly Row[]=[]) {
    this.cells = indexYards(rows,extraRows);
    const wanted=new Set(rows.filter(r=>r[6]).map(r=>r[7]));
    for (const house of buildings) {
      const seed=hash(house.id);
      if (wanted.has(seed)) this.homes.set(seed,house);
    }
    this.group.name = 'Tirana:residential-yards';
  }

  private gateBatch(gates:Row[],block:Block,near:boolean) {
    let unit=this.gateUnits.get(near);
    if(!unit){
      unit=yardGateGeometry(near);
      this.gateUnits.set(near,unit);
    }
    const mesh=new T.InstancedMesh(unit,this.gateFinish,gates.length*2);
    const probe=this.probe;
    let index=0;
    for(const [ax,az,bx,bz,height,,gap,seed] of gates){
      const colour=gatePaint[seed%gatePaint.length];
      const length=Math.hypot(bx-ax,bz-az);
      const factor=(gap+leafWidth)*.5/length;
      const yaw=Math.atan2(az-bz,bx-ax);
      probe.scale.set(leafWidth,height+.15,.30);
      for(const sign of [-1,1]){
        const x=(ax+bx)*.5+sign*(bx-ax)*factor;
        const z=(az+bz)*.5+sign*(bz-az)*factor;
        probe.position.set(x-block.x,groundHeight(x,z),z-block.z);
        probe.rotation.set(0,sign<0?yaw:yaw+Math.PI,0);
        probe.updateMatrix();
        mesh.setColorAt(index,colour);
        mesh.setMatrixAt(index++,probe.matrix);
      }
    }
    mesh.name=near?'Oborret:gates:near':'Oborret:gates:far';
    mesh.receiveShadow=true;
    mesh.computeBoundingSphere();
    return mesh;
  }

  private load(block:Block,near:boolean) {
    const parts = this.scratch;
    parts.length = 0;
    const box = (x:number,y:number,z:number,w:number,h:number,d:number,yaw:number,color:number,roll=0) => {
      parts.push(x,y,z,w,h,d,yaw,color,roll);
    };
    const sites:RoofSite[]=[];
    const gates:Row[]=[];
    const boundaryBox=onGrade(box);
    // The fabric and shutters share the near garden's double-sided vertex
    // colour batch. One material, even when the plot has no shrubs.
    const detail:number[]=[], colours:number[]=[];
    for (const row of block.rows) {
      if (row[10]===1) {
        paintBoundary(row,near,boundaryBox,gates);
        continue;
      }
      paintYard(row,near,box);
      if (!row[6]) continue;
      const house=this.homes.get(row[7]);
      if (house) {
        sites.push([house,row[7],row]);
        if(near)appendGateArbour(row,block.x,block.z,detail,colours);
        const front=paintEntrance(row,house,near,box);
        if(front)appendWindowFront(front,block.x,block.z,detail,colours);
      }
      const [ax,az,bx,bz,,,,seed,dx=0,dz=0]=row;
      const run=Math.hypot(dx,dz);
      if (run<.5) continue;
      const n=near ? Math.ceil(run/.86) : 1;
      const yaw=Math.atan2(dx,dz);
      for (let i=0;i<n;i++) {
        const t=(i+.5)/n;
        const tint=(seed+i)%3===0 ? 0xa69784 : 0xb5a897;
        box((ax+bx)*.5+dx*t,.018,(az+bz)*.5+dz*t,1.04,.052,run/n-.012,yaw,tint);
      }
    }
    const entrances=gates.length?this.gateBatch(gates,block,near):null;
    if (!parts.length) {
      if (entrances) {
        entrances.position.set(block.x,0,block.z);
        this.group.add(entrances);
      }
      return entrances;
    }
    const mesh = new T.InstancedMesh(this.geometry,this.material,parts.length/stride);
    const probe = this.probe;
    for (let i=0;i<parts.length;i+=stride) {
      const x=parts[i], y=parts[i+1], z=parts[i+2];
      probe.position.set(x-block.x,groundHeight(x,z)+y,z-block.z);
      probe.rotation.set(0,parts[i+6],parts[i+8],'YXZ');
      probe.scale.set(parts[i+3],parts[i+4],parts[i+5]);
      probe.updateMatrix();
      mesh.setMatrixAt(i/stride,probe.matrix);
      mesh.setColorAt(i/stride,this.tint.setHex(parts[i+7]));
    }
    if(entrances)mesh.add(entrances);
    mesh.name = near ? 'Oborret:near' : 'Oborret:far';
    mesh.position.set(block.x,0,block.z);
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    // Roof and garden use cell-local vertices and the same visibility bounds
    // as the wall batch. They never create a mesh or light per house.
    const roofs=roofGeometry(sites,block.x,block.z,near);
    if (roofs) {
      const tiles=new T.Mesh(roofs,this.roof);
      tiles.name='Tirana:terracotta';
      tiles.receiveShadow=true;
      mesh.add(tiles);
    }
    if (near && sites.length) {
      const plants=createYardGarden(block.rows.filter(r=>r[10]!==1),block.x,block.z,detail,colours);
      if (plants) {
        const garden=new T.Mesh(plants,this.shrubs);
        garden.name='Tirana:yard-garden';
        garden.receiveShadow=true;
        mesh.add(garden);
      }
    }
    this.group.add(mesh);
    return mesh;
  }

  private filter(block:Block) {
    const test = this.excluded;
    if (!test) return block;
    const omitted = new Set<number>();
    for (const row of block.rows) if (cutsTrack(row,test)) omitted.add(row[7]);
    return omitted.size ? {...block,rows:block.rows.filter(r=>!omitted.has(r[7]))} : block;
  }

  private release(cell:Loaded) {
    if (!cell.mesh) return;
    cell.mesh.removeFromParent();
    for (const child of cell.mesh.children) {
      // Gate geometry is shared by every cell at this level of detail.
      if (child instanceof T.InstancedMesh) child.dispose();
      else if (child instanceof T.Mesh) child.geometry.dispose();
    }
    cell.mesh.clear();
    cell.mesh.dispose();
    cell.mesh = null;
  }

  update(viewer?:{x:number;z:number},battery=false) {
    if (this.retired || !viewer) return;
    const {x,z} = viewer;
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    if (!this.pending && this.battery===battery && Math.hypot(x-this.lastX,z-this.lastZ)<3) return;
    this.pending=false;
    this.lastX=x;
    this.lastZ=z;
    this.battery=battery;
    const radius=battery ? 108 : 168;
    const detail=battery ? 26 : 52;
    for (const [key,cell] of this.loaded) {
      const d=distance(cell.block,x,z);
      if (d>radius+48) {
        this.release(cell);
        this.loaded.delete(key);
      } else if (cell.mesh) cell.mesh.visible=d<=radius;
    }
    let builds=0;
    for (const key of wallVisibleKeys(x,z,radius)) {
      const source=this.cells.get(key);
      if (!source) continue;
      const cell=this.loaded.get(key);
      // Keep the previous mesh through a small hysteresis band, even at rest.
      const near=distance(source,x,z)<detail+(cell?.near?10:0);
      if (cell && cell.near===near) continue;
      if (builds>=streamLimit) {
        this.pending=true;
        break;
      }
      const block=cell?.block ?? this.filter(source);
      if (cell) this.release(cell);
      this.loaded.set(key,{block,near,mesh:this.load(block,near)});
      builds++;
    }
  }

  retire() {
    if (this.retired) return;
    this.retired = true;
    for (const cell of this.loaded.values()) this.release(cell);
    this.loaded.clear();
    this.cells.clear();
    this.scratch.length=0;
    this.geometry.dispose();
    this.homes.clear();
    this.material.map?.dispose();
    this.material.dispose();
    this.roof.map?.dispose();
    this.roof.dispose();
    this.shrubs.dispose();
    for(const unit of this.gateUnits.values())unit.dispose();
    this.gateUnits.clear();
    this.gateFinish.dispose();
    this.group.removeFromParent();
  }

  dispose() { this.retire(); }
}
