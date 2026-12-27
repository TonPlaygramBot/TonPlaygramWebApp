import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {POST_OFFSET,POST_RADIUS} from './signMount.mjs';
import {signalHousing} from './SignalHousing';
import {fixtureBase,type PavingSource} from '../tirana-neighbourhood/raisedPaving';

export {SIGNAL_MOUNT} from './SignalHousing';

// Dimensions in the local frame of the existing Blender fixtures. The
// larger pole has two 48 mm radius posts, formerly piercing the printed face.
export const SIGN_MOUNT = {
 small:{height:2.43,depth:.057,width:.78,heightSpan:.78},
 direction:{height:3.23,depth:.081,width:3.22,heightSpan:1.12}
};

// Inferred roadside mounts are only .65 m outside the carriageway.
// Set the support spacing independently of the authored plate width.
export function directionBase(source:PavingSource|undefined,x:number,z:number,yaw:number,fallback:number){
 if(!source)return fallback;
 const dx=POST_OFFSET*Math.cos(yaw),dz=-POST_OFFSET*Math.sin(yaw);
 // Set the frame on the lower support. The uphill pole embeds in the
 // walk instead of suspending the lower one above a ramp.
 return Math.min(fixtureBase(source,x-dx,z-dz,fallback),fixtureBase(source,x+dx,z+dz,fallback));
}

// Merge the hardware into the existing material batch.
export function dressFixture(name:string,material:string,body:T.BufferGeometry) {
 const parts=[body];
 function add(piece:T.BufferGeometry) {
  const plain=piece.toNonIndexed();
  plain.deleteAttribute('uv');
  piece.dispose();
  parts.push(plain);
 }
 if(name==='traffic_signals'&&material==='dark')return signalHousing(body);
 if((name==='direction_pole'||name==='sign_pole')&&material==='steel'){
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
    const x=position.getX(i);
    if(Math.abs(x)>1.6)position.setZ(i,position.getZ(i)>0?front:front-backing);
    else position.setX(i,x+Math.sign(x)*(POST_OFFSET-.72));
   }
  }
  for(const x of wide?[-POST_OFFSET,POST_OFFSET]:[0]){
   const edge=wide ? POST_RADIUS : .054, base=wide?0:.09;
   add(new T.CylinderGeometry(r,edge,.052,10,1,true).translate(x,base+.048,0));
   add(new T.CylinderGeometry(edge,edge,.022,10,1,true).translate(x,base+.011,0));
   for(const offset of [-1,1]){
    const y=mount.height+offset*(wide ? .32:.135);
    add(new T.CylinderGeometry(r,r,.046,8,1,true).translate(x,y,0));
    // The channel grips the collar. The bottom of a yield sign narrows.
    add(new T.BoxGeometry(wide ? .91 : offset>0 ? .32 : .12,.046,.022).translate(x,y,front-backing-.011));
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
  // A staggered LED lattice under a curved diffuser. Average into
  // the existing mip chain rather than drawing a sprite per diode.
  const v=(row+.5)/5, u=(col+.5)/6+.5*(Math.round(v)&1);
  const diode=1-T.MathUtils.smoothstep(Math.hypot(u-Math.round(u),v-Math.round(v)),.12,.41);
  const edge=1-T.MathUtils.smoothstep(Math.abs(r2-.88),.01,.048);
  const shine=Math.max(0,1-Math.abs(y-.59+.3*x*x)*6)*Math.max(0,1-1.6*x*x);
  const shade=.09+core*(.63-.2*r2+.61*diode-.08*y)+.38*edge+.21*shine;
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
