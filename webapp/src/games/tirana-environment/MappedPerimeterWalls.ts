import * as T from 'three';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import type {WORLD} from '../tiranastreets/shared/world.mjs';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import type {StreetDetailOptions} from '../tirana-street-detail/StreetDetailLayer';
import {fenceUnitGeometry,fenceVisualBays,isFenceStyle,type FenceStyle} from './fenceVisualArt';
import {boundaryTint,fenceCloseUp,hedgeFinish,hedgeUnit,railedWallUnit,stoneTones,wallFinish,wallUnit,updateWallScan,type RailedWall,type StoneStyle} from './perimeterFinishes';
import type {EnvironmentMaterials} from './EnvironmentMaterials';
import {yardGateGeometry} from './yardGateArt';
import {mappedGateLeaves,mappedHedgeCells,mappedPerimeterCells,type GateLeaf,type HedgePanel} from './mappedPerimeterPlan.mjs';
import {wallVisibleKeys,WALL_CELL,type WallPanel} from './perimeterWallCore.mjs';
import type {PavingSource} from '../tirana-neighbourhood/raisedPaving';
import {FENCE_PAVING} from './fencePavingData.mjs';
import {FENCE_RAILS} from './fenceProfile.mjs';

// Keys include both clipped ends. A remapped span cannot inherit the fit
// of its predecessor merely by sharing a way ID.
const pavingFits=new Map(FENCE_PAVING.map(([id,ax,az,bx,bz,h,d,style,mask])=>
  [[id,ax,az,bx,bz,h,d,style].join(','),mask] as const));
const MAX_RISE=.125; // normalized fraction of the available panel height
const SILL_Y=.23+.06; // raised walk plus six centimetres of daylight

const FRAME_STREAM_LIMIT=3;
const RETIRE_BUFFER=60;
type Cell={root:T.Group; near:T.InstancedMesh[]; far:T.InstancedMesh[];gx:number;gz:number;detailed?:boolean;};

type Corner={x:number;z:number;panel:WallPanel};
const returnWidth=(p:WallPanel)=>isFenceStyle(p.style)?Math.min(.20,p.depth):p.depth+.055;

// Only the street-facing portions visible in the February 2026 references.
// Do not change the shared physical alignment or guess a finish around a bend.
function reviewedRail(p:WallPanel):RailedWall|undefined{
  if(p.surveyedHeight)return;
  if(p.id===1233009531&&p.style==='masonry'&&(p.edgeIndex===1||p.edgeIndex===2))return 'qemal-stafa';
  if(p.id===1181516497&&p.style==='wire-mesh'&&p.edgeIndex===0)return 'zhan-dark';
}

function cornerIndex(cells:Map<string,WallPanel[]>){
  const ends=new Map<string,{cell:string;panel:WallPanel;end:0|1}[]>();
  for(const [cell,panels] of cells)for(const panel of panels){
    for(const end of [0,1] as const){
      const key=(end?panel.b:panel.a).join(',');
      const list=ends.get(key)??[];
      list.push({cell,panel,end});
      ends.set(key,list);
    }
  }
  const corners=new Map<string,Corner[]>();
  for(const joint of ends.values()){
    // Join only two matching half-piers at an exact surviving endpoint.
    // An opening, clipped gate, fork or neighbouring way stays untouched.
    if(joint.length!==2)continue;
    const [{cell,panel:p,end},{panel:q,end:otherEnd}]=joint;
    if(p.id!==q.id||p.style!==q.style||p.height!==q.height||p.depth!==q.depth)continue;
    const dot=(p.b[0]-p.a[0])*(q.b[0]-q.a[0])+(p.b[1]-p.a[1])*(q.b[1]-q.a[1]);
    // Two square ends leave a V on the outside even at a shallow turn.
    // Measure the chord between their outside shoulders, not just the angle.
    // Reverse one tangent if both source rows start or end here. Never add a
    // post to a folded-back duplicate or a millimetre rounding discrepancy.
    const cosine=(end===otherEnd?-dot:dot)/(p.len*q.len);
    if(cosine<-.9||returnWidth(p)**2*(1-cosine)/2<.01**2)continue;
    const [x,z]=end?p.b:p.a;
    const list=corners.get(cell)??[];
    list.push({x,z,panel:p});
    corners.set(cell,list);
  }
  return corners;
}

// Rounded outer returns fill the notch left by two flat end faces.
// Every ring stays inside the endpoint disk used for road clearance.
function cornerUnit(){
  // Keep the coping and base creased like the adjoining square piers.
  const profile=[[.47,0],[.47,.11],[.438,.114],[.438,.924],
    [.47,.926],[.47,.952],[.499,.953],[.499,.999],[0,.999]];
  const lathe=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),8);
  const geometry=lathe.toNonIndexed();
  lathe.dispose();
  geometry.computeVertexNormals();
  return geometry;
}

/** Stream the shared perimeter plan without tying collision to camera distance. */
export class MappedPerimeterWalls {
  readonly group = new T.Group();
  private readonly shell = new T.BoxGeometry();
  private readonly material = new T.MeshStandardMaterial({roughness:.89});
  private readonly finishes = new Map<StoneStyle,{geometry:T.BufferGeometry;material:T.MeshStandardMaterial}>();
  private surfaces?:EnvironmentMaterials;
  private stoneScan?:T.MeshStandardMaterial;
  private readonly loaded = new Map<string,Cell>();
  private readonly fenceMaterials={
    'metal-rail':new T.MeshStandardMaterial({vertexColors:true,roughness:.56,metalness:.38}),
    'wire-mesh':new T.MeshStandardMaterial({vertexColors:true,roughness:.70,metalness:.25}),
    'wood-rail':new T.MeshStandardMaterial({vertexColors:true,roughness:.90,metalness:0})
  };
  private readonly fenceGeometry=new Map<string,T.BufferGeometry>();
  private readonly cells:Map<string,WallPanel[]>;
  private readonly hedges:Map<string,HedgePanel[]>;
  private readonly hedgeWays=new Map<string,{key:string;panel:HedgePanel}[]>();
  hedgeRevision=0;
  private readonly gates:Map<string,GateLeaf[]>;
  private gateFinish?:{near:T.BufferGeometry;far:T.BufferGeometry;material:T.MeshStandardMaterial};
  private hedgeFinish?:{near:T.BufferGeometry;far:T.BufferGeometry;material:T.MeshStandardMaterial};
  private readonly corners:Map<string,Corner[]>;
  private readonly cornerGeometry=cornerUnit();
  private readonly probe = new T.Object3D();
  private retired=false;
  private readonly hasPaving:boolean;
  private readonly career:boolean;

  // Single shared material for both LODs. Slab caps absorb moisture,
  // whereas a painted grille keeps a much tighter reflected highlight.
  private exterior(m:T.MeshStandardMaterial,kind:'masonry'|'metal'|'wood'){
    if(!this.career)return;
    m.userData.environmentSurface=true;
    m.userData.wallFinish=kind;
  }

  constructor(world:Pick<typeof WORLD,'roads'|'buildings'|'water'>, options:StreetDetailOptions & {paving?:PavingSource}={}){
    this.career=!!options.careerDetail;
    this.exterior(this.material,'masonry');
    this.exterior(this.fenceMaterials['wire-mesh'],'metal');
    this.exterior(this.fenceMaterials['metal-rail'],'metal');
    this.exterior(this.fenceMaterials['wood-rail'],'wood');
    this.hasPaving=!!options.paving;
    const excluded=options.track?ribbonExclusion(options.track):undefined;
    this.cells=mappedPerimeterCells(world,excluded);
    this.hedges=mappedHedgeCells(world,excluded);
    for(const [key,panels] of this.hedges)for(const panel of panels){
      const way='way/'+panel.id;
      const runs=this.hedgeWays.get(way)??[];
      runs.push({key,panel});
      this.hedgeWays.set(way,runs);
    }
    this.gates=mappedGateLeaves(world,this.cells,excluded);
    this.corners=cornerIndex(this.cells);
    this.group.name='Tirana:mapped-residential-perimeter-walls';
  }

  // Read-only view of the actual spans, after exclusions for this circuit.
  get pavingPanels():ReadonlyMap<string,readonly WallPanel[]>{return this.cells;}

  // The older Blender shrubs sample whole OSM ways, including stretches
  // clipped out of this plan. Only claim a sample on a *visible* matching
  // span. A 15 mm tolerance covers rounding of both centimetre datasets.
  ownsShrub({x,z,sourceId}:{x:number;z:number;sourceId?:string}){
    const runs=sourceId&&this.hedgeWays.get(sourceId);
    if(!runs)return false;
    for(const {key,panel:{a,b,len}} of runs){
      const dx=b[0]-a[0],dz=b[1]-a[1],u=x-a[0],v=z-a[1];
      const t=Math.max(0,Math.min(1,(u*dx+v*dz)/(len*len)));
      if((u-t*dx)**2+(v-t*dz)**2<=.015**2&&this.loaded.get(key)?.root.visible)return true;
    }
    return false;
  }

  // Own one view of the same scan used by roofs, bridges and flower troughs.
  enableStoneScan(surfaces:EnvironmentMaterials){
    this.surfaces=surfaces;
  }

  private masonry(cell:Cell,style:StoneStyle,panels:WallPanel[]){
    let finish=this.finishes.get(style);
    if(!finish){
      finish={geometry:wallUnit(style),material:wallFinish(style)};
      this.exterior(finish.material,'masonry');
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

  private entrances(cell:Cell,leaves:GateLeaf[]){
    const finish=this.gateFinish??={
      near:yardGateGeometry(true),far:yardGateGeometry(false),
      material:new T.MeshStandardMaterial({vertexColors:true,roughness:.68,metalness:.14})
    };
    this.exterior(finish.material,'metal');
    const near=new T.InstancedMesh(finish.near,finish.material,leaves.length);
    const far=new T.InstancedMesh(finish.far,finish.material,leaves.length);
    const node=this.probe,origin=cell.root.position;
    leaves.forEach(({x,z,yaw,height},i)=>{
      node.position.set(x-origin.x,groundHeight(x,z),z-origin.z);
      node.rotation.set(0,yaw,0);
      node.scale.set(1.05,height,.10);
      node.updateMatrix();
      near.setMatrixAt(i,node.matrix);far.setMatrixAt(i,node.matrix);
    });
    near.name='Tirana:folded-gate:near';far.name='Tirana:folded-gate:far';
    near.receiveShadow=far.receiveShadow=true;
    near.computeBoundingSphere();far.computeBoundingSphere();
    cell.root.add(near,far);
    cell.near.push(near);cell.far.push(far);
  }

  private railOnWall(cell:Cell,site:RailedWall,panels:WallPanel[]){
    const origin=cell.root.position,node=this.probe;
    const count=panels.reduce((n,p)=>n+Math.ceil(p.len/1.85),0);
    for(const detail of [true,false]){
      const key=site+':'+detail;
      let geometry=this.fenceGeometry.get(key);
      if(!geometry){
        geometry=railedWallUnit(site,detail);
        this.fenceGeometry.set(key,geometry);
      }
      const batch=new T.InstancedMesh(geometry,this.fenceMaterials['metal-rail'],count);
      batch.name='Tirana:railed-wall:'+site+(detail?':near':':far');
      batch.receiveShadow=true;
      let index=0;
      for(const p of panels){
        const dx=p.b[0]-p.a[0],dz=p.b[1]-p.a[1],bays=Math.ceil(p.len/1.85);
        const fence=isFenceStyle(p.style);
        node.rotation.set(0,Math.atan2(-dz,dx),0);
        node.scale.set(p.len/bays,fence?p.height*.991:p.height+.0525,returnWidth(p));
        for(let j=0;j<bays;j++){
          const t=(j+.5)/bays,x=p.a[0]+dx*t,z=p.a[1]+dz*t;
          const base=fence?groundHeight(x,z)-.025:groundHeight(p.x,p.z)-.03;
          node.position.set(x-origin.x,base,z-origin.z);
          node.updateMatrix();
          batch.setMatrixAt(index++,node.matrix);
        }
      }
      batch.computeBoundingSphere();
      cell.root.add(batch);
      (detail?cell.near:cell.far).push(batch);
    }
  }

  private greenery(cell:Cell,panels:HedgePanel[]){
    const finish=this.hedgeFinish??={
      near:hedgeUnit(true),far:hedgeUnit(false),
      material:hedgeFinish()
    };
    const count=panels.reduce((sum,p)=>sum+Math.ceil(p.len/2),0);
    const near=new T.InstancedMesh(finish.near,finish.material,count);
    const far=new T.InstancedMesh(finish.far,finish.material,count);
    const node=this.probe,origin=cell.root.position,tint=new T.Color();
    let index=0;
    for(const p of panels){
      const n=Math.ceil(p.len/2),dx=p.b[0]-p.a[0],dz=p.b[1]-p.a[1];
      // Maintain a single foliage family down each mapped way. Vary
      // individual clumps by world position so a new clipping panel
      // does not restart the same repeating light-to-dark sequence.
      const warmth=(Math.imul(p.id,2654435761)>>>0)/4294967296-.5;
      node.scale.set(p.len/n,p.height,p.depth);
      for(let j=0;j<n;j++){
        const t=(j+.5)/n,x=p.a[0]+dx*t,z=p.a[1]+dz*t;
        const hash=Math.imul(Math.round(x*100),374761393)^Math.imul(Math.round(z*100),668265263);
        node.position.set(x-origin.x,groundHeight(x,z),z-origin.z);
        node.rotation.set(0,Math.atan2(-dz,dx)+(hash&1?Math.PI:0),0);
        node.updateMatrix();
        tint.setRGB(1+.31*warmth,1+.08*warmth,1-.38*warmth).multiplyScalar(.88+.22*(hash>>>0)/4294967296);
        near.setMatrixAt(index,node.matrix);far.setMatrixAt(index,node.matrix);
        near.setColorAt(index,tint);far.setColorAt(index,tint);index++;
      }
    }
    near.name='Tirana:yard-hedge:near';far.name='Tirana:yard-hedge:far';
    near.receiveShadow=far.receiveShadow=true;
    near.computeBoundingSphere();far.computeBoundingSphere();
    cell.root.add(near,far);
    cell.near.push(near);cell.far.push(far);
  }

  private load(key:string,panels:WallPanel[]){
    const [gx,gz]=key.split(':').map(Number), x0=gx*WALL_CELL,z0=gz*WALL_CELL;
    const root=new T.Group();root.name=key;root.position.set(x0,0,z0);
    const cell:Cell={root,near:[],far:[],gx,gz};
    const node=this.probe;
    if(panels.some(reviewedRail)){
      for(const site of ['qemal-stafa','zhan-dark'] as const){
        const rows=panels.filter(p=>reviewedRail(p)===site);
        if(rows.length)this.railOnWall(cell,site,rows);
      }
      panels=panels.filter(p=>!reviewedRail(p));
    }
    for(const style of Object.keys(stoneTones) as StoneStyle[]){
      const walls=panels.filter(p=>(p.id===1181516496&&p.edgeIndex===3&&p.style==='masonry'?'stone':p.style)===style);
      if(walls.length)this.masonry(cell,style,walls);
    }
    const buckets=new Map<FenceStyle,{bay:ReturnType<typeof fenceVisualBays>[number];id:number;weight:number}[]>();
    for(const p of panels){
      if(!isFenceStyle(p.style))continue;
      const rows=buckets.get(p.style)??[];
      const mask=this.hasPaving?pavingFits.get([p.id,...p.a,...p.b,p.height,p.depth,p.style].join(','))??0:0;
      const [,y,,,h]=FENCE_RAILS[p.style][0];
      for(const [i,bay] of fenceVisualBays({...p,style:p.style},groundHeight).entries()){
        const rise=(mask&(1<<i))?(SILL_Y-bay.y)/bay.height-(y-h/2):0;
        rows.push({bay,id:p.id,weight:T.MathUtils.clamp(rise/MAX_RISE,0,1)});
      }
      buckets.set(p.style,rows);
    }
    for(const [style,bays] of buckets){
      if(!bays.length)continue;
      const fitted=bays.some(b=>b.weight>0);
      for(const detail of [true,false]){
        const k=style+':'+detail+':'+fitted;
        let geo=this.fenceGeometry.get(k);
        if(!geo){
          geo=detail?fenceCloseUp(style):fenceUnitGeometry(style,false);
          if(!detail)geo.setAttribute('color',new T.BufferAttribute(new Float32Array(geo.attributes.position.count*3).fill(1),3));
          if(fitted){
            // A single shared morph changes only the rail and its fixings.
            // Feet, caps, openings, footprint and draw count stay unchanged.
            const raised=detail?fenceCloseUp(style,MAX_RISE):fenceUnitGeometry(style,false,MAX_RISE);
            geo.morphAttributes.position=[raised.attributes.position];
            geo.morphAttributes.normal=[raised.attributes.normal];
            raised.dispose();
          }
          this.fenceGeometry.set(k,geo);
        }
        const batch=new T.InstancedMesh(geo,this.fenceMaterials[style],bays.length);
        const pose=fitted?new T.Mesh(geo,this.fenceMaterials[style]):undefined;
        batch.name=style+(detail?':near':':far');
        batch.receiveShadow=true;
        for(let i=0;i<bays.length;i++){
          const {bay,id,weight}=bays[i];
          if(pose){
            pose.morphTargetInfluences![0]=weight;
            batch.setMorphAt(i,pose);
          }
          node.position.set(bay.x-x0,bay.y,bay.z-z0);
          node.rotation.set(0,bay.yaw,0);
          node.scale.set(bay.width,bay.height,Math.min(.20,bay.depth));
          node.updateMatrix();batch.setMatrixAt(i,node.matrix);
          batch.setColorAt(i,boundaryTint(style,id));
        }
        if(batch.morphTexture)batch.morphTexture.needsUpdate=true;
        batch.instanceMatrix.needsUpdate=true;
        if(batch.instanceColor)batch.instanceColor.needsUpdate=true;
        batch.computeBoundingSphere();root.add(batch);
        (detail?cell.near:cell.far).push(batch);
      }
    }
    const leaves=this.gates.get(key);
    if(leaves?.length)this.entrances(cell,leaves);
    const hedges=this.hedges.get(key);
    if(hedges?.length){this.greenery(cell,hedges);this.hedgeRevision++;}
    const corners=this.corners.get(key);
    if(corners){
      // Both detail levels share one cap per join, even across a cell seam.
      const batch=new T.InstancedMesh(this.cornerGeometry,this.material,corners.length);
      batch.name='Tirana:boundary-returns';
      batch.receiveShadow=true;
      node.rotation.set(0,0,0);
      corners.forEach(({x,z,panel:p},i)=>{
        const fence=isFenceStyle(p.style);
        const width=returnWidth(p);
        node.position.set(x-x0,groundHeight(x,z)-(fence ? .025 : .03),z-z0);
        node.scale.set(width,fence?p.height*.991:p.height+.0525,width);
        node.updateMatrix();
        batch.setMatrixAt(i,node.matrix);
        batch.setColorAt(i,boundaryTint(p.style,p.id).multiplyScalar(fence?1:.84));
      });
      batch.computeBoundingSphere();
      root.add(batch);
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
      if(cell.root.visible!==active.has(key)&&this.hedges.has(key))this.hedgeRevision++;
      if(!retained.has(key)){this.release(cell);this.loaded.delete(key);}
      else{
        cell.root.visible=active.has(key);
        if(cell.root.visible)this.selectDetail(cell,x,z,battery);
      }
    }
    let added=0;
    for(const key of visible){
      const panels=this.cells.get(key);
      if((panels||this.hedges.has(key))&&!this.loaded.has(key)){
        this.selectDetail(this.load(key,panels??[]),x,z,battery);
        if(++added>=FRAME_STREAM_LIMIT)break;
      }
    }
    if(this.surfaces&&this.finishes.size){
      if(!battery)this.stoneScan??=this.surfaces.create('rough_concrete');
      for(const {material} of this.finishes.values())updateWallScan(material,battery?undefined:this.stoneScan);
    }
  }

  retire(){
    if(this.retired)return;
    this.retired=true;
    for(const cell of this.loaded.values())this.release(cell);
    this.loaded.clear();
    this.cells.clear();
    this.corners.clear();
    this.gates.clear();
    if(this.gateFinish){
      this.gateFinish.near.dispose();this.gateFinish.far.dispose();
      this.gateFinish.material.dispose();
      this.gateFinish=undefined;
    }
    this.hedges.clear();this.hedgeWays.clear();this.hedgeRevision++;
    if(this.hedgeFinish){
      this.hedgeFinish.near.dispose();this.hedgeFinish.far.dispose();
      this.hedgeFinish.material.map?.dispose();
      this.hedgeFinish.material.dispose();
      this.hedgeFinish=undefined;
    }
    this.cornerGeometry.dispose();
    this.shell.dispose();
    this.material.dispose();
    for(const {geometry,material} of this.finishes.values()){
      geometry.dispose();
      // The relief belongs to this bay style. Photographs belong to surfaces.
      material.bumpMap?.dispose();
      material.dispose();
    }
    this.finishes.clear();
    this.surfaces?.dispose();
    this.surfaces=undefined;
    this.stoneScan=undefined;
    for(const mat of Object.values(this.fenceMaterials))mat.dispose();
    for(const g of this.fenceGeometry.values())g.dispose();
    this.fenceGeometry.clear();
    this.group.removeFromParent();
  }

  dispose(){this.retire();}
}
