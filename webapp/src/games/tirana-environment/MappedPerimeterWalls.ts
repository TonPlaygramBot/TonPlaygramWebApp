import * as T from 'three';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import type {WORLD} from '../tiranastreets/shared/world.mjs';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import type {StreetDetailOptions} from '../tirana-street-detail/StreetDetailLayer';
import {CLIPPED_WALL_PANELS} from './clippedPerimeterWallData.mjs';
import {fenceUnitGeometry,fenceVisualBays,isFenceStyle,type FenceStyle} from './fenceVisualArt';
import {boundaryTint,fenceCloseUp,stoneTones,wallFinish,wallUnit,type StoneStyle} from './perimeterFinishes';
import {RESIDENTIAL_AREA_BOUNDARY_PANELS} from './mappedResidentialAreaBoundaryData.mjs';
import {RESIDENTIAL_RETURN_PANELS} from './mappedResidentialReturnData.mjs';
import {RESIDENTIAL_FRONTAGE_PANELS} from './mappedResidentialFrontageData.mjs';
import {ORDINARY_BOUNDARY_PANELS} from './mappedOrdinaryBoundaryData.mjs';
import {buildWallCells,wallVisibleKeys,WALL_CELL,type WallPanel} from './perimeterWallCore.mjs';

const FRAME_STREAM_LIMIT=3;
const RETIRE_BUFFER=60;
type Cell={root:T.Group; near:T.InstancedMesh[]; far:T.InstancedMesh[];gx:number;gz:number;detailed?:boolean;};

/** A map-sourced visual layer only: no changes to collision, track or navigation. */
export class MappedPerimeterWalls {
  readonly group = new T.Group();
  private readonly shell = new T.BoxGeometry();
  private readonly material = new T.MeshStandardMaterial({roughness:.89});
  private readonly finishes = new Map<StoneStyle,{geometry:T.BufferGeometry;material:T.MeshStandardMaterial}>();
  private readonly loaded = new Map<string,Cell>();
  private readonly fenceMaterials={
    'metal-rail':new T.MeshStandardMaterial({vertexColors:true,roughness:.56,metalness:.38}),
    'wire-mesh':new T.MeshStandardMaterial({vertexColors:true,roughness:.70,metalness:.25}),
    'wood-rail':new T.MeshStandardMaterial({vertexColors:true,roughness:.90,metalness:0})
  };
  private readonly fenceGeometry=new Map<string,T.BufferGeometry>();
  private readonly cells:Map<string,WallPanel[]>;
  private readonly probe = new T.Object3D();
  private retired=false;

  constructor(world:Pick<typeof WORLD,'roads'|'buildings'|'water'>, options:StreetDetailOptions={}){
    const panels=[
      ...CLIPPED_WALL_PANELS,...ORDINARY_BOUNDARY_PANELS,
      ...RESIDENTIAL_AREA_BOUNDARY_PANELS,...RESIDENTIAL_FRONTAGE_PANELS,...RESIDENTIAL_RETURN_PANELS
    ];
    this.cells=buildWallCells(panels,world,options.track?ribbonExclusion(options.track):undefined,{preclipped:true});
    this.group.name='Tirana:mapped-residential-perimeter-walls';
  }

  private masonry(cell:Cell,style:StoneStyle,panels:WallPanel[]){
    let finish=this.finishes.get(style);
    if(!finish){
      finish={geometry:wallUnit(style),material:wallFinish(style)};
      this.finishes.set(style,finish);
    }
    const far=new T.InstancedMesh(this.shell,this.material,panels.length*2);
    const count=panels.reduce((n,p)=>n+Math.ceil(p.len/3.25),0);
    const near=new T.InstancedMesh(finish.geometry,finish.material,count);
    const node=this.probe;
    const {x:x0,z:z0}=cell.root.position;
    let index=0;
    panels.forEach((p,i)=>{
      const base=groundHeight(p.x,p.z)-.03;
      const dx=p.b[0]-p.a[0],dz=p.b[1]-p.a[1];
      const tint=boundaryTint(style,p.id);
      node.rotation.set(0,Math.atan2(-dz,dx),0);
      // Split the same segment in local coordinates. The bay count adjusts
      // pier spacing without ever extending a clipped end or adding a gate.
      const bays=Math.ceil(p.len/3.25);
      node.scale.set(p.len/bays,p.height+.0525,p.depth+.055);
      for(let j=0;j<bays;j++){
        const t=(j+.5)/bays;
        node.position.set(p.a[0]+dx*t-x0,base,p.a[1]+dz*t-z0);
        node.updateMatrix();
        near.setMatrixAt(index,node.matrix);
        near.setColorAt(index++,tint);
      }
      node.position.set(p.x-x0,base+p.height/2,p.z-z0);
      node.scale.set(p.len,p.height,p.depth);
      node.updateMatrix();
      far.setMatrixAt(i*2,node.matrix);
      far.setColorAt(i*2,tint.multiplyScalar(.87));
      node.position.y=base+p.height+.02;
      node.scale.set(p.len,.065,p.depth+.055);
      node.updateMatrix();
      far.setMatrixAt(i*2+1,node.matrix);
      far.setColorAt(i*2+1,tint.multiplyScalar(1.13));
    });
    for(const mesh of [far,near]){
      mesh.receiveShadow=true;
      mesh.computeBoundingSphere();
      cell.root.add(mesh);
    }
    cell.near.push(near);
    cell.far.push(far);
  }

  private load(key:string,panels:WallPanel[]){
    const [gx,gz]=key.split(':').map(Number), x0=gx*WALL_CELL,z0=gz*WALL_CELL;
    const root=new T.Group();root.name=key;root.position.set(x0,0,z0);
    const cell:Cell={root,near:[],far:[],gx,gz};
    const node=this.probe;
    for(const style of Object.keys(stoneTones) as StoneStyle[]){
      const walls=panels.filter(p=>p.style===style);
      if(walls.length)this.masonry(cell,style,walls);
    }
    const buckets=new Map<FenceStyle,{bay:ReturnType<typeof fenceVisualBays>[number];id:number}[]>();
    for(const p of panels){
      if(!isFenceStyle(p.style))continue;
      const rows=buckets.get(p.style)??[];
      for(const bay of fenceVisualBays({...p,style:p.style},groundHeight))rows.push({bay,id:p.id});
      buckets.set(p.style,rows);
    }
    for(const [style,bays] of buckets){
      if(!bays.length)continue;
      for(const detail of [true,false]){
        const k=style+':'+detail;
        let geo=this.fenceGeometry.get(k);
        if(!geo){
          geo=detail?fenceCloseUp(style):fenceUnitGeometry(style,false);
          if(!detail)geo.setAttribute('color',new T.BufferAttribute(new Float32Array(geo.attributes.position.count*3).fill(1),3));
          this.fenceGeometry.set(k,geo);
        }
        const batch=new T.InstancedMesh(geo,this.fenceMaterials[style],bays.length);
        batch.name=style+(detail?':near':':far');
        batch.receiveShadow=true;
        for(let i=0;i<bays.length;i++){
          const {bay,id}=bays[i];
          node.position.set(bay.x-x0,bay.y,bay.z-z0);
          node.rotation.set(0,bay.yaw,0);
          node.scale.set(bay.width,bay.height,Math.min(.20,bay.depth));
          node.updateMatrix();batch.setMatrixAt(i,node.matrix);
          batch.setColorAt(i,boundaryTint(style,id));
        }
        batch.instanceMatrix.needsUpdate=true;
        if(batch.instanceColor)batch.instanceColor.needsUpdate=true;
        batch.computeBoundingSphere();root.add(batch);
        (detail?cell.near:cell.far).push(batch);
      }
    }
    this.group.add(root);this.loaded.set(key,cell);
    return cell;
  }

  private release(cell:Cell){
    cell.root.removeFromParent();
    for(const child of cell.root.children)if(child instanceof T.InstancedMesh)child.dispose();
    cell.root.clear();
  }

  private selectDetail(cell:Cell,x:number,z:number,battery:boolean){
    const x0=cell.gx*WALL_CELL,z0=cell.gz*WALL_CELL;
    const distance=Math.hypot(Math.max(x0-x,0,x-x0-WALL_CELL),Math.max(z0-z,0,z-z0-WALL_CELL));
    // Turning back across a cell edge should not make the ironwork flicker.
    const detail=distance<(battery?21:62)+(cell.detailed?5:0);
    cell.detailed=detail;
    for(const mesh of cell.near)mesh.visible=detail;
    for(const mesh of cell.far)mesh.visible=!detail;
  }

  update(viewer?:{x:number;z:number},battery=false){
    if(this.retired||!viewer||!Number.isFinite(viewer.x)||!Number.isFinite(viewer.z))return;
    const {x,z}=viewer,radius=battery?108:168;
    const visible=wallVisibleKeys(x,z,radius), active=new Set(visible);
    const retained=new Set(wallVisibleKeys(x,z,radius+RETIRE_BUFFER));
    for(const [key,cell] of this.loaded){
      if(!retained.has(key)){this.release(cell);this.loaded.delete(key);}
      else{
        cell.root.visible=active.has(key);
        if(cell.root.visible)this.selectDetail(cell,x,z,battery);
      }
    }
    let added=0;
    for(const key of visible){
      const panels=this.cells.get(key);
      if(panels&&!this.loaded.has(key)){
        this.selectDetail(this.load(key,panels),x,z,battery);
        if(++added>=FRAME_STREAM_LIMIT)break;
      }
    }
  }

  retire(){
    if(this.retired)return;
    this.retired=true;
    for(const cell of this.loaded.values())this.release(cell);
    this.loaded.clear();
    this.cells.clear();
    this.shell.dispose();
    this.material.dispose();
    for(const {geometry,material} of this.finishes.values()){
      geometry.dispose();
      material.map?.dispose();
      material.dispose();
    }
    this.finishes.clear();
    for(const mat of Object.values(this.fenceMaterials))mat.dispose();
    for(const g of this.fenceGeometry.values())g.dispose();
    this.fenceGeometry.clear();
    this.group.removeFromParent();
  }

  dispose(){this.retire();}
}
