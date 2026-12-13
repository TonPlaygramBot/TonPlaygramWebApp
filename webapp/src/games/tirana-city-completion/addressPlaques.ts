import * as T from 'three';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {nearestPoint} from './placementCore.mjs';
import type {facadeModules} from './facadeCore.mjs';

type Door=ReturnType<typeof facadeModules>[number];
type Building={id:string;tags?:Record<string,string>};
type Label={street:string;number:string};

// Archived OSM building → [road array position, segment id]. Check the slot
// before use so a changed archive cannot silently associate another street.
// The survey test rechecks the approach and neighbouring footprints offline.
// © OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright
export const addressRoads:Record<string,readonly [number,string]>={
  '265788333':[66456,'768892683:1'],
  '318665839':[66455,'768892683:0'],
  '331541070':[397,'30823233:13'],
  '331541318':[26085,'463120217:0'],
  '405908844':[6321,'173566218:6'],
  '440680130':[16975,'255038668:1'],
  '478498075':[79183,'1222810314:3'],
  '655089650':[388,'30823233:4'],
  '836446507':[428,'30823242:17'],
  '870745504':[16647,'237086713:5'],
  '979487717':[54883,'712141217:3'],
  '1167735320':[387,'30823233:3'],
  '1171439967':[71115,'1171008639:2'],
  '1181043867':[22465,'458711311:4'],
  '1182616594':[5150,'173434163:6'],
  '1184338121':[39538,'473587861:0'],
  '1231118023':[18673,'278711060:13'],
};

// Called for previously approved residential entrance bays only. The front
// normal is the Blender door's local +Z, including reversed footprint rings.
export function addressLabel(building:Building,door:Door):Label|undefined {
  const ref=addressRoads[building.id];
  if(!ref||door.model!=='entrance_bay'||door.buildingId!==building.id)return;
  const road=NEIGHBOURHOOD.roads[ref[0]];
  const number=building.tags?.['addr:housenumber'],street=building.tags?.['addr:street'];
  if(!number||!/^\d{1,3}$/.test(number)||!street||road?.id!==ref[1]||road.name!==street||
    road.walk||road.layer||road.bridge||road.tunnel)return;
  const [x,z]=nearestPoint([door.x,door.z],road.a,road.b);
  const dx=x-door.x,dz=z-door.z,length=Math.hypot(dx,dz),gap=length-road.w/2;
  if(!(gap>=1&&gap<=16&&dx*Math.sin(door.yaw)+dz*Math.cos(door.yaw)>=.85*length))return;
  return {number,street};
}

const limit=4, width=256, height=128;

// Only visible labels enter this four-slot atlas. Use the archived spelling
// including Albanian diacritics. Artwork and mounting positions are estimates.
export function paintAddress(ctx:CanvasRenderingContext2D,slot:number,label:Label){
  const x=slot*width;
  ctx.save();
  ctx.translate(x,0);
  ctx.beginPath();
  ctx.rect(0,0,width,height);
  ctx.clip();
  ctx.fillStyle='#102535';
  ctx.fillRect(0,0,width,height);
  const glaze=ctx.createLinearGradient(0,4,24,124);
  glaze.addColorStop(0,'#4270a1');
  glaze.addColorStop(.27,'#184882');
  glaze.addColorStop(.82,'#0d3365');
  glaze.addColorStop(1,'#285781');
  ctx.fillStyle=glaze;
  ctx.fillRect(4,4,248,120);
  ctx.strokeStyle='#edf4eb';
  ctx.lineWidth=3;
  ctx.beginPath();
  ctx.moveTo(20,10);
  for(const [a,b,c,d] of [[246,10,246,20],[246,118,236,118],[10,118,10,108],[10,10,20,10]])
    ctx.arcTo(a,b,c,d,9);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle='#fffdf2';
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.font='bold 84px sans-serif';
  ctx.fillText(label.number,128,55,166);
  ctx.font='bold 19px sans-serif';
  ctx.fillText(label.street,128,101,204);
  for(const u of [24,232]){
    ctx.fillStyle='#0a2345';
    ctx.beginPath();ctx.arc(u,64,6,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#d5d1bb';
    ctx.beginPath();ctx.arc(u,63,4,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#656951';ctx.fillRect(u-3,62,6,2);
  }
  ctx.restore();
}

function createBatch(root:T.Group){
  if(typeof document==='undefined')return;
  const canvas=document.createElement('canvas');
  canvas.width=width*limit;
  canvas.height=height;
  const ctx=canvas.getContext('2d');
  if(!ctx||!ctx.createLinearGradient(0,0,1,1))return;
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  // Right-hand fixed transom. The glass ends at .1525, the crossbar at
  // .8695 and the upper frame starts at 1.145. All positions are door local.
  const plate=new T.BoxGeometry(.418,.216,.021).translate(.49,1.006,.163);
  const geometry=new T.BufferGeometry(),indices:number[]=[];
  const count=plate.attributes.position.count;
  const attr=(size:number)=>new T.BufferAttribute(new Float32Array(count*limit*size),size);
  const positions=attr(3).setUsage(T.DynamicDrawUsage),normals=attr(3).setUsage(T.DynamicDrawUsage),uv=attr(2);
  geometry.setAttribute('position',positions);
  geometry.setAttribute('normal',normals);
  geometry.setAttribute('uv',uv);
  for(let slot=0;slot<limit;slot++){
    const base=slot*count;
    for(let j=0;j<count;j++){
      // Leave the edge texels dark on the short return faces.
      const face=plate.attributes.normal.getZ(j)>.99;
      const u=face?2+plate.attributes.uv.getX(j)*(width-4):2;
      const v=face?2+plate.attributes.uv.getY(j)*(height-4):2;
      uv.setXY(base+j,(slot+u/width)/limit,v/height);
    }
    for(const index of plate.index!.array)indices.push(base+index);
  }
  geometry.setIndex(indices);
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({map,roughness:.44,metalness:.12}));
  mesh.name='Tirana:street-address-plaques';
  mesh.visible=false;
  mesh.frustumCulled=false;
  mesh.receiveShadow=true;
  root.add(mesh);
  const slots:Label[]=[];
  const vector=new T.Vector3();
  return {
    set(slot:number,label:Label,matrix:T.Matrix4){
      if(slots[slot]===label)return;
      slots[slot]=label;
      paintAddress(ctx,slot,label);
      map.needsUpdate=true;
      for(let j=0;j<count;j++){
        vector.fromBufferAttribute(plate.attributes.position,j).applyMatrix4(matrix);
        positions.setXYZ(slot*count+j,vector.x,vector.y,vector.z);
        vector.fromBufferAttribute(plate.attributes.normal,j).transformDirection(matrix);
        normals.setXYZ(slot*count+j,vector.x,vector.y,vector.z);
      }
      positions.needsUpdate=normals.needsUpdate=true;
    },
    show(n:number){
      mesh.visible=n>0;
      geometry.setDrawRange(0,n*plate.index!.count);
    },
    dispose(){
      mesh.removeFromParent();
      mesh.material.dispose();
      map.dispose();
      geometry.dispose();
      plate.dispose();
    }
  };
}

export class AddressPlaques {
  private labels=new WeakMap<Door,Label>();
  private batch?:ReturnType<typeof createBatch>;
  private count=0;
  private disposed=false;
  constructor(private root:T.Group){}
  register(b:Building,door:Door){
    const label=addressLabel(b,door);
    if(label)this.labels.set(door,label);
  }
  reset(){this.count=0;}
  include(door:Door,matrix:T.Matrix4,viewer:{x:number;z:number},battery:boolean){
    const label=this.labels.get(door);
    if(!label||this.disposed||this.count>=(battery?2:limit))return;
    if(Math.hypot(viewer.x-door.x,viewer.z-door.z)>(battery?22:45))return;
    this.batch??=createBatch(this.root);
    this.batch?.set(this.count++,label,matrix);
  }
  flush(){this.batch?.show(this.count);}
  dispose(){
    this.disposed=true;
    this.batch?.dispose();
    this.batch=undefined;
  }
}
