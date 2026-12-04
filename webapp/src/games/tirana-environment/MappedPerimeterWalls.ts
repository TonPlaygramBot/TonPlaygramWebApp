import * as T from 'three';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import type {WORLD} from '../tiranastreets/shared/world.mjs';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import type {StreetDetailOptions} from '../tirana-street-detail/StreetDetailLayer';
import {CLIPPED_WALL_PANELS} from './clippedPerimeterWallData.mjs';
import {buildWallCells,wallVisibleKeys,WALL_CELL,type WallPanel} from './perimeterWallCore.mjs';

const colors={masonry:0xbdad99,concrete:0xbcb9ad,stone:0x999286};
const FRAME_STREAM_LIMIT=3;
const RETIRE_BUFFER=60;

/** A map-sourced visual layer only: no changes to collision, track or navigation. */
export class MappedPerimeterWalls {
  readonly group = new T.Group();
  private readonly shell = new T.BoxGeometry();
  private readonly material = new T.MeshStandardMaterial({roughness:.89});
  private readonly loaded = new Map<string,T.InstancedMesh>();
  private readonly cells:Map<string,WallPanel[]>;
  private readonly probe = new T.Object3D();
  private retired=false;

  constructor(world:Pick<typeof WORLD,'roads'|'buildings'|'water'>, options:StreetDetailOptions={}){
    this.cells=buildWallCells(CLIPPED_WALL_PANELS,world,options.track?ribbonExclusion(options.track):undefined,{preclipped:true});
    this.group.name='Tirana:mapped-residential-perimeter-walls';
  }

  private load(key:string,panels:WallPanel[]){
    const [gx,gz]=key.split(':').map(Number), x0=gx*WALL_CELL,z0=gz*WALL_CELL;
    const mesh=new T.InstancedMesh(this.shell,this.material,panels.length*2);
    mesh.name=key;mesh.position.set(x0,0,z0);mesh.receiveShadow=true;
    const node=this.probe;
    panels.forEach((p,i)=>{
      const base=groundHeight(p.x,p.z)-.03, yaw=Math.atan2(p.a[1]-p.b[1],p.b[0]-p.a[0]);
      const tint=new T.Color(colors[p.style]).multiplyScalar(.92+(p.id%13)*.012);
      node.rotation.set(0,yaw,0);
      node.position.set(p.x-x0,base+p.height/2,p.z-z0);
      node.scale.set(p.len,p.height,p.depth);
      node.updateMatrix();mesh.setMatrixAt(i*2,node.matrix);mesh.setColorAt(i*2,tint);
      node.position.y=base+p.height+.02;
      node.scale.set(p.len,.065,p.depth+.055);
      node.updateMatrix();mesh.setMatrixAt(i*2+1,node.matrix);
      mesh.setColorAt(i*2+1,tint.multiplyScalar(.85));
    });
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    mesh.computeBoundingSphere();
    this.group.add(mesh);this.loaded.set(key,mesh);
  }

  update(viewer?:{x:number;z:number},battery=false){
    if(this.retired||!viewer||!Number.isFinite(viewer.x)||!Number.isFinite(viewer.z))return;
    const {x,z}=viewer,radius=battery?108:168;
    const visible=wallVisibleKeys(x,z,radius), active=new Set(visible);
    const retained=new Set(wallVisibleKeys(x,z,radius+RETIRE_BUFFER));
    for(const [key,mesh] of this.loaded){
      if(!retained.has(key)){mesh.removeFromParent();mesh.dispose();this.loaded.delete(key);}
      else mesh.visible=active.has(key);
    }
    let added=0;
    for(const key of visible){
      const panels=this.cells.get(key);
      if(panels&&!this.loaded.has(key)){
        this.load(key,panels);
        if(++added>=FRAME_STREAM_LIMIT)break;
      }
    }
  }

  retire(){
    if(this.retired)return;
    this.retired=true;
    for(const mesh of this.loaded.values()){mesh.removeFromParent();mesh.dispose();}
    this.loaded.clear();
    this.cells.clear();
    this.shell.dispose();
    this.material.dispose();
    this.group.removeFromParent();
  }

  dispose(){this.retire();}
}
