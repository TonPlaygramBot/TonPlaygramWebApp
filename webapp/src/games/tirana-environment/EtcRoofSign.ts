import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Art scale only. The caller retains the exact existing sign anchor and yaw.
// Enlarge in its own façade plane, leaving the projected depth unchanged.
export const ETC_ROOF_SIGN_SCALE=1.65;
const SCALE=ETC_ROOF_SIGN_SCALE;
const WIDTH=1.1, HEIGHT=1.7, STROKE=.23, SPACING=1.46, CENTRE=1.14;
const BEVEL=.022, DEPTH=.25, Z_CENTRE=.14;

type Point=readonly [number,number];
function letter(outline:readonly Point[],offset:number){
  const shape=new T.Shape();
  outline.forEach(([x,y],i)=>{
    const X=(offset+x)*SCALE,Y=(CENTRE+y)*SCALE;
    if(i===0)shape.moveTo(X,Y);else shape.lineTo(X,Y);
  });
  shape.closePath();
  return new T.ExtrudeGeometry(shape,{
    depth:DEPTH-2*BEVEL,steps:1,curveSegments:1,
    bevelEnabled:true,bevelThickness:BEVEL,bevelSize:BEVEL,bevelSegments:1
  }).translate(0,0,Z_CENTRE-DEPTH/2+BEVEL);
}
function support(x:number,y:number,z:number,w:number,h:number,d:number){
  return new T.BoxGeometry(w*SCALE,h*SCALE,d).translate(x*SCALE,y*SCALE,z);
}
function mesh(parts:T.BufferGeometry[],material:T.MeshStandardMaterial,name:string){
  const geometry=mergeGeometries(parts);
  parts.forEach(p=>p.dispose());
  if(!geometry){material.dispose();throw new Error('ETC sign geometry merge failed');}
  const result=new T.Mesh(geometry,material);
  result.name=name;result.receiveShadow=true;
  return result;
}
export function buildEtcRoofSign(){
  const root=new T.Group();
  const l=-WIDTH/2,r=WIDTH/2,b=-HEIGHT/2,t=HEIGHT/2,s=STROKE;
  // Continuous, connected outlines. E's centre stroke is joined to its
  // stem rather than floating away as separate box pieces.
  const e:Point[]=[[l,b],[r,b],[r,b+s],[l+s,b+s],[l+s,-s/2],
    [r-.16,-s/2],[r-.16,s/2],[l+s,s/2],[l+s,t-s],[r,t-s],[r,t],[l,t]];
  const tee:Point[]=[[-s/2,b],[s/2,b],[s/2,t-s],[r,t-s],[r,t],[l,t],[l,t-s],[-s/2,t-s]];
  const c:Point[]=[[l,b],[r,b],[r,b+s],[l+s,b+s],[l+s,t-s],[r,t-s],[r,t],[l,t]];
  root.add(mesh([letter(e,-SPACING),letter(tee,0),letter(c,SPACING)],
    new T.MeshStandardMaterial({color:0xe8e0d5,roughness:.36,metalness:.12,emissive:0xa35639,emissiveIntensity:.22}),
    'ETC continuous bevelled letters'));
  // Preserve all three existing roof-contact centres and footprints. Only
  // the post heights and above-roof sign beam grow with the glyphs.
  const supports=[-1.50,0,1.50].map(x=>new T.BoxGeometry(.12,.44*SCALE,.45).translate(x,.22*SCALE,-.02));
  supports.push(support(0,.37,-.03,4.18,.12,.18));
  root.add(mesh(supports,new T.MeshStandardMaterial({color:0x323c41,roughness:.64,metalness:.16}),
    'ETC existing sign support profile'));
  return root;
}
