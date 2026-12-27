import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const SIGNAL_MOUNT={height:3.8,step:.35,depth:.307};

// Curled metal blade, open below the glass. Short returns at the sides keep
// the lit disc visible from low car cameras and the other side of a bend.
function visor(){
 const positions:number[]=[],indices:number[]=[];
 const segments=12;
 for(let j=0;j<=segments;j++){
  const angle=(j/segments-.5)*Math.PI*1.08,x=Math.sin(angle),y=Math.cos(angle);
  const lip=.352+.094*y;
  for(const radius of [.154,.146])positions.push(x*radius,y*radius,.285,x*radius,y*radius,lip);
  const a=j*4;
  if(j<segments)indices.push(
   a,a+1,a+4, a+4,a+1,a+5,           // shell
   a+2,a+6,a+3, a+6,a+7,a+3,       // interior
   a+1,a+3,a+5, a+5,a+3,a+7       // rolled edge
  );
  if(!j)indices.push(a,a+2,a+1,a+1,a+2,a+3);
  if(j===segments)indices.push(a,a+1,a+2,a+2,a+1,a+3);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setIndex(indices);
 g.computeVertexNormals();
 return g;
}

// Keep the existing Blender mast, chamfered housing, lens seats and call
// box. Select the three old rectangular shelves by profile, not face order.
function shell(body:T.BufferGeometry){
 const p=body.getAttribute('position'),indices:number[]=[];
 const shelf=(i:number)=>Math.abs(Math.abs(p.getX(i))-.225)<.0001&&p.getY(i)>3;
 for(let i=0;i<p.count;i+=3){
  if(shelf(i)&&shelf(i+1)&&shelf(i+2))continue;
  indices.push(i,i+1,i+2);
 }
 // Close the original 8 mm air gap to the housing at z=.27.
 for(let i=0;i<p.count;i++)if(Math.abs(p.getZ(i)-.278)<.0001)p.setZ(i,.269);
 body.setIndex(indices);
 const result=body.toNonIndexed();
 body.dispose();
 return result;
}

export function signalHousing(body:T.BufferGeometry){
 const parts:T.BufferGeometry[]=[];
 function add(g:T.BufferGeometry,hex:number){
  const part=g.index?g.toNonIndexed():g;
  if(part!==g)g.dispose();
  part.deleteAttribute('uv');
  const count=part.getAttribute('position').count;
  const color=new T.Color(hex),rgb=new T.Uint8BufferAttribute(new Uint8Array(count*3),3,true);
  for(let i=0;i<count;i++)rgb.setXYZ(i,color.r,color.g,color.b);
  part.setAttribute('color',rgb);
  parts.push(part);
 }
 add(shell(body),0x424f53);
 const {height,step,depth}=SIGNAL_MOUNT;
 const bezel=[new T.Vector2(.14,-.021),new T.Vector2(.134,.004),new T.Vector2(.117,.004)];
 for(let i=0;i<3;i++){
  const y=height-i*step;
  add(new T.LatheGeometry(bezel,16).rotateX(Math.PI/2).translate(0,y,depth),0x7b898b);
  add(visor().translate(0,y,0),0x293235);
  for(const side of [-1,1]){
   add(new T.BoxGeometry(.024,.1,.061).translate(.215*side,y,.19),0x768588);
  }
 }
 // A recessed push plate, amber casing and clamp share the same batch.
 // The existing box starts at x=.10, beyond the .062 m radius of the post.
 add(new T.CylinderGeometry(.071,.071,.116,10).translate(0,1.4,0),0x737e80);
 add(new T.BoxGeometry(.118,.082,.082).translate(.07,1.4,.051),0x67777a);
 add(new T.BoxGeometry(.136,.221,.014).translate(.17,1.4,.181),0xf5af21);
 add(new T.BoxGeometry(.113,.194,.008).translate(.17,1.4,.191),0x203338);
 add(new T.CylinderGeometry(.043,.048,.013,12).rotateX(Math.PI/2).translate(.17,1.36,.201),0xbcc6c4);
 add(new T.CylinderGeometry(.034,.036,.011,12).rotateX(Math.PI/2).translate(.17,1.36,.212),0xffc43c);
 for(const s of [-1,1])add(new T.BoxGeometry(.009,.039,.005).rotateZ(s*.79).translate(.17+s*.012,1.443,.197),0xeff2db);
 // Flare the mast into the existing square concrete block.
 add(new T.CylinderGeometry(.073,.103,.09,10).translate(0,.184,0),0x748185);
 const result=mergeGeometries(parts)!;
 for(const g of parts)g.dispose();
 return result;
}
