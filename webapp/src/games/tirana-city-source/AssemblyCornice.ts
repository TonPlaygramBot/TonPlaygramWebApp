import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Public elevation in city-parliament.jpg. Keep the bundled timber portal,
// raised letters, emblem, palms, pilasters and existing scale/placement.
// The shallow pediment, dentils and mouldings are original approximations.
export function assemblyCornice(){
  const parts:T.BufferGeometry[]=[];
  const plaster=0xd4d5c7,stone=0xc4c9c6,shadow=0x888e8e,gold=0xbb995a;
  const light=0xe6dec9,slate=0x849198;
  function finish(g:T.BufferGeometry,tone:number){
    const tint=new T.Color(tone),n=g.getAttribute('position').count;
    const color=new T.BufferAttribute(new Float32Array(n*3),3);
    for(let i=0;i<n;i++)color.setXYZ(i,tint.r,tint.g,tint.b);
    g.setAttribute('color',color);
    parts.push(g);
  }
  const unit=new T.BoxGeometry();
  function strip(x:number,y:number,z:number,w:number,h:number,d:number,tone:number,roll=0){
    finish(unit.clone().scale(w,h,d).rotateZ(roll).translate(x,y,z),tone);
  }
  strip(0,12.68,.28,23.16,.16,.69,slate);
  strip(0,12.86,.39,23.26,.22,.76,stone);
  for(let i=-39;i<=39;i++)strip(i*.294,12.857,.795,.168,.225,.19,gold);
  strip(0,13.077,.394,23.35,.24,.981,light);
  strip(0,13.253,.344,23.41,.126,1.16,stone);
  strip(0,13.345,.31,23.45,.061,1.18,shadow);
  const gable=new T.BufferGeometry();
  gable.setAttribute('position',new T.Float32BufferAttribute([
    -10.39,13.36,.19,10.39,13.36,.19,0,14.48,.19
  ],3));
  gable.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,.5,1],2));
  gable.setIndex([0,1,2]);gable.computeVertexNormals();
  finish(gable,slate);
  for(const side of [-1,1]){
    strip(side*5.2,13.92,.158,10.527,.101,.35,light,-side*.107);
    const x=side*6.625;
    // Recessed upper plaster fields and gold surrounds of the side bays.
    strip(x,8.862,.254,5.54,4.95,.197,plaster);
    strip(x,6.346,.34,4.53,.19,.299,gold);
    strip(x,6.162,.37,4.31,.18,.284,light);
    strip(x,5.493,.26,3.98,1.164,.133,stone);
    strip(x,1.605,.26,3.98,.865,.158,stone);
    for(const sign of [-1,1]){
      // Hide the two cut edges of the original tall window reveals.
      strip(x+sign*2.41,3.796,.243,.77,5.18,.131,plaster);
      strip(x+sign*2.06,3.747,.35,.15,5.12,.19,gold);
      strip(x+sign*1.904,3.746,.371,.097,5.02,.133,light);
    }
    for(const y of [1.977,4.838])strip(x,y,.34,3.89,.123,.161,shadow);
  }
  for(const x of [-10.1,-3.6,3.6,10.1]){
    for(let j=-3;j<=3;j++)strip(x+j*.161,11.55,.786,.085,.204,.13,light);
    strip(x,11.974,.36,1.74,.093,.958,light);
    strip(x,1.102,.34,1.21,.077,.91,stone);
  }
  unit.dispose();
  const geometry=mergeGeometries(parts,false)!;
  parts.forEach(g=>g.dispose());
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.81}));
  mesh.name='Kuvendi · pediment and window surrounds';
  mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}
