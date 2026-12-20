import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Dimensions in the local frame of the existing Blender fixtures. The
// larger pole has two 48 mm radius posts, formerly piercing the printed face.
export const SIGNAL_MOUNT = {height:3.8, step:.35, depth:.307};
export const SIGN_MOUNT = {
 small:{height:2.43,depth:.057,width:.78,heightSpan:.78},
 direction:{height:3.23,depth:.081,width:3.22,heightSpan:1.12}
};

// Merge the hardware into the existing material batch. Its rear edge meets
// the housing at z=.288 and its top clears the underside of the visors.
export function dressFixture(name:string,material:string,body:T.BufferGeometry) {
 const parts=[body];
 function add(piece:T.BufferGeometry) {
  const plain=piece.toNonIndexed();
  plain.deleteAttribute('uv');
  piece.dispose();
  parts.push(plain);
 }
 if(name==='traffic_signals'&&material==='dark'){
  for(let i=0;i<3;i++){
   const y=SIGNAL_MOUNT.height-i*SIGNAL_MOUNT.step;
   const profile=[new T.Vector2(.139,-.02),new T.Vector2(.135,.002),new T.Vector2(.117,.002)];
   add(new T.LatheGeometry(profile,16).rotateX(Math.PI/2).translate(0,y,SIGNAL_MOUNT.depth));
  }
 }else if((name==='direction_pole'||name==='sign_pole')&&material==='steel'){
  const wide=name==='direction_pole';
  const mount=wide?SIGN_MOUNT.direction:SIGN_MOUNT.small;
  const r=wide ? .054 : .042;
  // The baked 3.30 m board was centred on both shafts. Keep its outline
  // and place its 13 mm metal backing ahead of the clamp channels.
  const backing=wide ? .013 : 0;
  const front=mount.depth-.001;
  if(wide){
   const position=body.getAttribute('position');
   for(let i=0;i<position.count;i++){
    if(Math.abs(position.getX(i))>1.6)position.setZ(i,position.getZ(i)>0?front:front-backing);
   }
  }
  for(const x of wide?[-.72,.72]:[0]){
   for(const offset of [-1,1]){
    const y=mount.height+offset*(wide ? .32:.135);
    add(new T.CylinderGeometry(r,r,.046,8,1,true).translate(x,y,0));
    // The channel grips the collar. The bottom of a yield sign narrows.
    add(new T.BoxGeometry(wide?1.36:offset>0 ? .32 : .12,.046,.022).translate(x,y,front-backing-.011));
   }
  }
 }
 if(parts.length===1)return body;
 const geometry=mergeGeometries(parts)!;
 for(const part of parts)part.dispose();
 return geometry;
}

// Indexed convex glass sits behind the front lip. Generate a single
// mipmapped diffuser per city, shared by all three phases and dark lenses.
// Texels blend to the original lamp colour at driving distance.
export function signalOptics(capacity:number) {
 const geometry=new T.LatheGeometry([
  new T.Vector2(.122,-.003),new T.Vector2(.113,.005),new T.Vector2(.086,.012),new T.Vector2(0,.016)
 ],16).rotateX(Math.PI/2);
 const position=geometry.getAttribute('position'),uv=geometry.getAttribute('uv');
 for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)/.244+.5,position.getY(i)/.244+.5);
 const size=96,pixels=new Uint8Array(size*size*4);
 for(let row=0;row<size;row++)for(let col=0;col<size;col++){
  const x=(col+.5)*2/size-1,y=(row+.5)*2/size-1;
  const r2=x*x+y*y;
  const core=1-T.MathUtils.smoothstep(r2,.72,1);
  const diode=Math.cos(Math.PI*col/3)*Math.cos(Math.PI*row/3);
  const shade=.23+core*(.67-.15*r2+.14*diode-.05*y);
  const offset=(row*size+col)*4;
  pixels[offset]=pixels[offset+1]=pixels[offset+2]=Math.round(255*Math.min(1,shade));
  pixels[offset+3]=255;
 }
 const map=new T.DataTexture(pixels,size,size);
 map.generateMipmaps=true;
 map.minFilter=T.LinearMipmapLinearFilter;
 map.magFilter=T.LinearFilter;
 map.needsUpdate=true;
 const mesh=new T.InstancedMesh(geometry,new T.MeshBasicMaterial({map,toneMapped:false}),capacity*3);
 mesh.name='Tirana · signal lenses';
 mesh.count=0;
 mesh.frustumCulled=false;
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
 return mesh;
}
