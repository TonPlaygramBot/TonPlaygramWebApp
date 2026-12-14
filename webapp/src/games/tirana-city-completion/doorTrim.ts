import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {RESIDENTIAL_YARD_ROWS} from '../tirana-environment/residentialYardData.mjs';
import {allowsFacadeAirConditioner} from '../tirana-city-source/shopfrontClimate.mjs';
import {DEDICATED_ACCESS_BUILDING_IDS} from '../tiranastreets/shared/rooftopSiteConfig.mjs';
import {regionAt} from '../tirana-regional-detail/layout';
import {eastOwnsWall} from '../tirana-tabakeve/eastAnchors.mjs';
import {hash} from './placementCore.mjs';
import {EntranceHalls} from './entranceHall';
import type {facadeModules} from './facadeCore.mjs';

type Bay=ReturnType<typeof facadeModules>[number];
type Building={id:string|number;h:number;p:number[][];tags?:Record<string,string>;minHeight?:number;
  sourceBuildingId?:unknown;part?:unknown;special?:unknown;name?:string};
const homes=new Set(['apartments','house','villa','residential','terrace','detached','semidetached_house','yes']);
const exclude=['amenity','shop','office','tourism','craft','brand','historic','military','government','entrance',
  'building:part','building:material','building:colour','construction','healthcare','religion','name'];
const yards=new Set(RESIDENTIAL_YARD_ROWS.map(row=>row[7]));
const paint=[0x23685f,0x924338,0x456583,0x935d37,0x435349,0x465361].map(value=>new T.Color(value));

/** Only an existing doorway in the generic near kit can get trim. Keep the
 * authored courtyard entrances, regional porches and street shops intact. */
export function doorSeed(b:Building,door:Bay){
  const t=b.tags,seed=hash(String(b.id));
  if(door.model!=='entrance_bay'||!t||!homes.has(t.building)||!(b.h>=3)||b.minHeight||b.name||
    b.special||b.sourceBuildingId||b.part||exclude.some(key=>t[key])||yards.has(seed)||
    DEDICATED_ACCESS_BUILDING_IDS.has(String(b.id))||eastOwnsWall(b,door)||
    !allowsFacadeAirConditioner(b,0))return;
  if(b.h<14){
    let x=0,z=0;
    for(const p of b.p){x+=p[0];z+=p[1];}
    if(regionAt(x/b.p.length,z/b.p.length))return;
  }
  return seed;
}

// Coordinates use the Blender entrance_bay origin. The glass is at +.1525,
// the existing pulls at +.262 and the canopy extends to +.845. Keep the
// textured leaves below the canopy, behind those pulls and above the sill.
function ironwork(diamonds:boolean){
  const parts:T.BufferGeometry[]=[];
  const brass=0xcf9e57,black=0x202728,cream=0xf1e6cf;
  function part(x:number,y:number,z:number,w:number,h:number,d:number,color=0xffffff,
                shade=1,tilt=0){
    const g=new T.BoxGeometry(w,h,d).rotateZ(tilt).translate(x,y,z);
    const normal=g.getAttribute('normal');
    const rgb=new T.Float32BufferAttribute(new Float32Array(normal.count*3),3);
    const tint=new T.Color(color);
    for(let i=0;i<normal.count;i++){
      const light=shade*(.88+.12*normal.getZ(i)+.19*normal.getY(i));
      rgb.setXYZ(i,tint.r*light,tint.g*light,tint.b*light);
    }
    g.setAttribute('color',rgb);
    g.setAttribute('enamel',new T.Uint8BufferAttribute(new Uint8Array(normal.count).fill(color===0xffffff?1:0),1));
    parts.push(g);
  }
  const height=diamonds?.66:.84;
  for(const side of [-1,1]){
    const x=.49*side,y=-1.105+height/2;
    // Raised lower panels, narrow kick plates and upper transom bars.
    part(x,y,.171,.909,height,.032);
    part(x,y,.191,.79,height-.132,.012,0xffffff,.52);
    part(x,y,.202,.739,height-.187,.018,0xffffff,1.14);
    part(x,-1.056,.202,.884,.047,.012,brass);
    part(x,.835,.194,.922,.069,.055);
    const bottom=-1.105+height;
    for(const a of [-1,1])part(x+a*.43,(1.145+bottom)/2,.186,.038,1.15-bottom,.041);
    if(diamonds){
      // A diamond framed by a pair of straight uprights, with a central rosette.
      for(const a of [-1,1]){
        part(x+a*.29,.178,.197,.024,1.255,.042);
        for(const c of [-1,1])part(x+a*.142,.178+c*.206,.199,.03,.516,.037,
          0xffffff,1,a*c*.604);
      }
      part(x,.178,.196,.023,1.26,.025);
      part(x,.178,.218,.088,.088,.028,brass,1,Math.PI/4);
    }else{
      part(x,.277,.196,.043,1.1,.052);
      part(x,.469,.199,.854,.037,.041);
      // A brass letter flap in the active leaf.
      if(side>0){
        part(x,-.407,.211,.34,.093,.021,black);
        part(x,-.397,.229,.32,.066,.02,brass);
      }
    }
  }
  // The keypad and its jamb sit on the wall, clear of both door leaves.
  part(1.199,.074,.04,.198,.352,.082,black);
  part(1.199,.074,.09,.171,.328,.018,cream);
  part(1.199,.152,.104,.126,.098,.012,black);
  for(let i=0;i<3;i++)part(1.199,.039-.047*i,.105,.104,.029,.014,brass);
  const geometry=mergeGeometries(parts)!;
  for(const p of parts)p.dispose();
  geometry.computeBoundingBox();
  return geometry;
}

/** Reuse the real door transforms on both the baked and asynchronously
 * loaded versions. Only painted faces receive the per-address tint. */
export class DoorTrim{
  private material=new T.MeshStandardMaterial({vertexColors:true,roughness:.49,metalness:.33});
  private batches:T.InstancedMesh[]=[];
  private used=0;
  private poses=Array.from({length:18},()=>new T.Matrix4());
  private halls:EntranceHalls;
  constructor(root:T.Group){
    this.halls=new EntranceHalls(root);
    this.material.customProgramCacheKey=()=> 'tirana-door-enamel-v1';
    this.material.onBeforeCompile=s=>{
      s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float enamel;')
        .replace('#include <color_vertex>',`#include <color_vertex>
          // Restore the original vertex colour on brass, stone and the bell.
          if(enamel<.5) vColor.rgb=color.rgb;`);
    };
    for(const diamonds of [false,true]){
      const m=new T.InstancedMesh(ironwork(diamonds),this.material,18);
      m.name=diamonds?'Tirana:diamond-door':'Tirana:panel-door';
      m.count=0;m.visible=false;m.frustumCulled=false;m.receiveShadow=true;
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.batches.push(m);root.add(m);
    }
  }
  include(seed:number|undefined,transform:T.Matrix4,viewer:{x:number;z:number},battery:boolean){
    if(seed==null||this.used>=(battery?6:18))return;
    const pos=transform.elements;
    if(Math.hypot(viewer.x-pos[12],viewer.z-pos[14])>(battery?27:58))return;
    // Overlapping source shells can submit the same doorway with two
    // incompatible panel patterns. Keep opposite faces of party walls.
    for(let i=0;i<this.used;i++)if(this.poses[i].equals(transform))return;
    this.poses[this.used].copy(transform);
    const mesh=this.batches[seed&1];
    mesh.setMatrixAt(mesh.count,transform);
    mesh.setColorAt(mesh.count++,paint[(seed>>>1)%paint.length]);
    this.halls.include(seed,transform);
    this.used++;
  }
  flush(){
    this.halls.flush();
    for(const mesh of this.batches){
      mesh.visible=mesh.count>0;
      if(mesh.visible){
        mesh.instanceMatrix.needsUpdate=true;
        mesh.instanceColor!.needsUpdate=true;
      }
    }
  }
  reset(){this.halls.reset();this.used=0;for(const m of this.batches)m.count=0;}
  dispose(){
    if(!this.batches.length)return;
    this.halls.dispose();
    for(const m of this.batches){m.removeFromParent();m.geometry.dispose();m.dispose();}
    this.batches.length=0;
    this.material.dispose();
  }
}
