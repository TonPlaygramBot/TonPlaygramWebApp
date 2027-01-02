import {uploadRetailBatch} from './retailBatches';
import * as T from 'three';
import type {WindowPlan} from './shopWindows.mjs';
import {doorHours,schedules} from './shopHours';
import {drawGlassAtlas,etchingCells,glassAtlasSize as size} from './shopGlassArt';

let shared:T.CanvasTexture|undefined, users=0;

function getTexture(){
  if(!shared){
    const image=drawGlassAtlas();
    if(!image)return;
    shared=new T.CanvasTexture(image);
    shared.name='Tirana · punime në xham';
    shared.anisotropy=4;
    shared.colorSpace=T.SRGBColorSpace;
  }
  users++;
  return shared;
}

// Share the signs and glass pass's placement, culling and kit eligibility.
// A single draw covers both kinds of print even on mixed-use streets.
export class ShopLettering{
  readonly mesh:T.InstancedMesh<T.PlaneGeometry,T.MeshStandardMaterial>;
  private readonly atlas:T.InstancedBufferAttribute;
  private readonly local=new T.Matrix4();
  private dead=false;
  private requested=false;

  constructor(){
    const geo=new T.PlaneGeometry();
    this.atlas=new T.InstancedBufferAttribute(new Float32Array(48*4),4);
    this.atlas.setUsage(T.DynamicDrawUsage);
    geo.setAttribute('letteringCell',this.atlas);
    const mat=new T.MeshStandardMaterial({roughness:.53,transparent:true,alphaTest:.055,depthWrite:false,
      emissive:0xffffff,emissiveIntensity:0});
    mat.userData.environmentLight='business';
    mat.userData.nightIntensity=.49;
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='attribute vec4 letteringCell;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
        #include <uv_vertex>
        vMapUv=letteringCell.xy+uv*letteringCell.zw;
        vEmissiveMapUv=vMapUv;
      `);
    };
    mat.customProgramCacheKey=()=> 'tirana-lettering-v1';
    this.mesh=new T.InstancedMesh(geo,mat,48);
    this.mesh.name='Tirana:glass-etchings-and-opening-hours';
    this.mesh.frustumCulled=false;
    this.mesh.visible=false;
    this.mesh.count=0;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  }

  begin(){this.mesh.count=0}
  setNightRetail(){this.mesh.material.emissiveIntensity=.49}
  private put(p:WindowPlan['panes'][number],parent:T.Matrix4,w:number,h:number,x:number,y:number,
              u:number,v:number,du:number,dv:number){
    const i=this.mesh.count++;
    this.local.makeScale(w,h,1).setPosition(x,y,p.z+.006);
    this.mesh.setMatrixAt(i,this.local.premultiply(parent));
    this.atlas.setXYZW(i,u/size,1-(v+dv)/size,du/size,dv/size);
  }

  add(id:string,plan:WindowPlan,parent:T.Matrix4,distance:number,battery:boolean,open?:boolean){
    if(this.dead||distance>(battery?14:28)||plan.panes.length<2||this.mesh.count>(battery?14:46))return;
    const hours=doorHours.get(id),cell=plan.etching===undefined?undefined:etchingCells[plan.etching];
    if(!cell&&hours===undefined)return;
    const door=plan.panes[plan.panes.length-1];
    if(door.h<1.98)return;
    // Measure in physical metres, including the width scale applied to the
    // 4 m neighbourhood kits. Preserve aspect at any authored store width.
    const ex=parent.elements;
    const scale=Math.hypot(ex[0],ex[1],ex[2]);
    if(scale<.01)return;
    if(cell){
      const pane=plan.panes[plan.panes.length===3&&plan.flip?1:0];
      const width=Math.min(pane.w*scale*(pane.split ? .40 : .69),1.29);
      if(pane.w*scale*.69>=.49&&pane.h>1.74){
        const x=pane.x+(plan.flip?-1:1)*(pane.split ? .25*pane.w : .13*(pane.w-width/scale));
        const y=pane.y+Math.min(.28,pane.h*.12);
        this.put(pane,parent,width/scale,width*.5,x,y,cell.x,cell.y,cell.w,cell.h);
      }
    }
    if(hours!==undefined&&door.w*scale>.51){
      const width=Math.min(.405,door.w*scale*(door.split ? .37 : .50));
      // Fit the status above the weekly hours, on the same door leaf.
      // Leave a slot for the timetable when the batch reaches its limit.
      if(open!==undefined&&schedules.length<=144&&this.mesh.count<(battery?15:47)){
        const w=width*1.14;
        this.put(door,parent,w/scale,w*76/208,door.x+(door.split ? .25*door.w : 0),door.y+.57,
          open?0:208,1452,208,76);
      }
      this.put(door,parent,width/scale,width*76/96,door.x+(door.split ? .25*door.w : 0),door.y+.266,
        hours%16*96,768+Math.floor(hours/16)*76,96,76);
    }
  }

  end(){
    const mesh=this.mesh;
    if(!this.dead && !this.requested && mesh.count){
      this.requested=true;
      const map=getTexture();
      if(map){
        mesh.material.map=mesh.material.emissiveMap=map;
        mesh.material.needsUpdate=true;
      }
    }
    mesh.visible=!this.dead && mesh.count>0 && !!mesh.material.map;
    if(mesh.visible)uploadRetailBatch(mesh,this.atlas);
  }
  dispose(){
    if(this.dead)return;
    this.dead=true;
    this.mesh.removeFromParent();
    if(this.mesh.material.map&&--users===0){
      shared?.dispose();shared=undefined;
    }
    this.mesh.material.map=this.mesh.material.emissiveMap=null;
    this.mesh.dispose();this.mesh.material.dispose();this.mesh.geometry.dispose();
  }
}
