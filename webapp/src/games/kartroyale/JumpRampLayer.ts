import * as T from 'three';
import type {Track} from './simulation.mjs';
import {jumpRamps,rampDeckHeight,type JumpRamp} from './jumpRamps.mjs';
import {surfaceHeight} from './racingSurface.mjs';

/** A sloped deck, solid sides and bright chevrons, batched into one draw. */
export function createJumpRampLayer(track:Track){
  const group=new T.Group();group.name='Boost jump ramps';
  const positions:number[]=[],colors:number[]=[],indices:number[]=[];
  const dark=new T.Color('#283d48'),blue=new T.Color('#49daf3'),edge=new T.Color('#f4ce58');
  const rib=new T.Color('#415969'),white=new T.Color('#dcfeff');
  const quad=(r:JumpRamp,points:number[][],color:T.Color)=>{
    const base=positions.length/3,s=Math.sin(r.yaw),c=Math.cos(r.yaw);
    for(const [x,y,z] of points){const wx=r.x+c*x+s*z,wz=r.z-s*x+c*z;positions.push(wx,surfaceHeight(track,wx,wz)+.14+y,wz);colors.push(color.r,color.g,color.b);}
    indices.push(base,base+2,base+1,base+1,base+2,base+3);
  };
  for(const r of jumpRamps(track)){
    const w=r.width/2,l=r.length/2;
    const strip=(left:number,right:number,from:number,to:number,color:T.Color)=>{
      const start=rampDeckHeight(r,from)+.012,end=rampDeckHeight(r,to)+.012;
      quad(r,[[left,start,from],[right,start,from],[left,end,to],[right,end,to]],color);
    };
    // Narrow deck ribs and alternating reflective kerbs keep the approach
    // visible at speed. Everything remains in the same vertex-colour batch.
    for(let i=0;i<20;i++){
      const segment=r.length/20,z=-l+i*segment,next=z+segment;
      const y=rampDeckHeight(r,z),y2=rampDeckHeight(r,next);
      quad(r,[[-w,y,z],[w,y,z],[-w,y2,next],[w,y2,next]],dark);
      if(i%2===0)strip(-w+.26,w-.26,z,z+.046,rib);
      for(const side of [-1,1]){
        quad(r,[[side*w,0,z],[side*w,y,z],[side*w,0,next],[side*w,y2,next]],i%2?dark:edge);
        strip(side*w,side*(w-.17),z,next,i%2?edge:dark);
        strip(side*(w-.21),side*(w-.255),z,next,blue);
      }
    }
    quad(r,[[-w,0,l],[w,0,l],[-w,r.height,l],[w,r.height,l]],dark);
    for(const z of [-3.4,-1.0,1.1,2.9])for(const side of [-1,1]){
      const x=side*(w-.34),top=(along:number)=>rampDeckHeight(r,along)+.024;
      quad(r,[[x,top(z-.75),z-.75],[x,top(z-.28),z-.28],
        [0,top(z+.26),z+.26],[0,top(z+.73),z+.73]],z>2?white:blue);
    }
    strip(-w+.25,w-.25,l-.16,l,white);
  }
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.setIndex(indices);geometry.computeVertexNormals();
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.72}));mesh.receiveShadow=true;group.add(mesh);return group;
}
