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
  // The dentils are embedded against the frieze and the projecting course
  // above. Reuse the four exposed faces and spend the saved triangles on
  // the door, upper parapet, transoms and window fields at street level.
  const dentil=unit.clone();
  const visible=unit.groups.filter(g=>g.materialIndex!==2 && g.materialIndex!==5);
  dentil.setIndex(visible.flatMap(g=>Array.from(unit.index!.array.slice(g.start,g.start+g.count))));
  const pane=new T.PlaneGeometry();
  function inlay(x:number,y:number,z:number,w:number,h:number,color:number){
    finish(pane.clone().scale(w,h,1).translate(x,y,z),color);
  }
  strip(0,12.68,.28,23.16,.16,.69,slate);
  strip(0,12.86,.39,23.26,.22,.76,stone);
  for(let i=-39;i<=39;i++)finish(dentil.clone().scale(.168,.225,.19).translate(i*.294,12.857,.795),gold);
  strip(0,13.077,.394,23.35,.24,.981,light);
  strip(0,13.253,.344,23.41,.126,1.16,stone);
  strip(0,13.345,.31,23.45,.061,1.18,shadow);
  // Slate parapet, capped at its shoulders in the 2017 elevation.
  strip(0,13.637,.117,20.79,.557,.12,slate);
  strip(0,13.937,.142,20.89,.061,.213,light);
  const gable=new T.BufferGeometry();
  gable.setAttribute('position',new T.Float32BufferAttribute([
    -10.39,13.95,.19,10.39,13.95,.19,0,14.604,.19
  ],3));
  gable.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,.5,1],2));
  gable.setIndex([0,1,2]);gable.computeVertexNormals();
  finish(gable,slate);
  for(const side of [-1,1]){
    strip(side*5.2,14.282,.207,10.49,.101,.26,light,-side*.063);
    strip(side*10.28,13.994,.172,.62,.105,.29,stone);
    // Fine brass door surrounds and the inset panelled transom.
    for(const [dx,z,tone,w] of [[2.54,.661,gold,.115],[2.363,.687,light,.177],[2.238,.769,shadow,.063]]){
      inlay(side*dx,3.912,z,w,5.48,tone);
    }
    const wood=0x502c22;
    inlay(side*1.121,3.692,.841,2.237,4.96,wood);
    for(const column of [.556,1.655]){
      for(const [mid,h] of [[1.918,1.06],[3.714,2.234],[5.535,.852]]){
        inlay(side*column,mid,.849,.905,h,0x926145);
        inlay(side*column,mid,.857,.794,h-.112,0x42251e);
        inlay(side*column,mid,.865,.672,h-.23,mid===3.714?0x292630:0x633925);
      }
    }
    const x=side*6.625;
    // Recessed upper plaster fields and gold surrounds of the side bays.
    strip(x,8.862,.254,5.54,4.95,.197,plaster);
    strip(x,6.346,.34,4.53,.19,.299,gold);
    strip(x,6.162,.37,4.31,.18,.284,light);
    strip(x,5.493,.26,3.98,1.164,.133,stone);
    strip(x,1.605,.26,3.98,.865,.158,stone);
    // Transom, pale curtains, slender mullions and the recessed trim fields
    // of both side bays. Keep all of them within the original gold frame.
    for(const [y,h] of [[5.493,.993],[1.606,.612]]){
      inlay(x,y,.34,3.4,h,gold);
      inlay(x,y,.348,3.284,h-.107,light);
      inlay(x,y,.356,3.1,h-.236,stone);
    }
    const mahogany=0x443330;
    inlay(x,3.417,.287,3.717,2.754,mahogany);
    for(let j=-1;j<=1;j++){
      const centre=x+j*1.16;
      inlay(centre,3.217,.302,1.077,2.181,0x33444c);
      inlay(centre,4.542,.304,1.077,.315,0x687f8a);
      for(let k=-1;k<=1;k++){
        inlay(centre+k*.241,3.225,.315,.225,2.047,k===0?0xb3b8b7:0x979fa3);
        inlay(centre+k*.241,4.544,.321,.032,.326,mahogany);
      }
      for(const edge of [-1,1])inlay(centre+edge*.399,3.203,.329,.032,2.126,mahogany);
    }
    inlay(x,2.464,.334,3.56,.035,mahogany);
    for(const sign of [-1,1]){
      // Hide the two cut edges of the original tall window reveals.
      strip(x+sign*2.41,3.796,.243,.77,5.18,.131,plaster);
      strip(x+sign*2.06,3.747,.35,.15,5.12,.19,gold);
      strip(x+sign*1.904,3.746,.371,.097,5.02,.133,light);
    }
    for(const y of [1.977,4.838])strip(x,y,.34,3.89,.123,.161,shadow);
  }
  inlay(0,6.726,.712,5.245,.173,gold);
  inlay(0,6.58,.759,5.021,.103,light);
  for(const x of [-10.1,-3.6,3.6,10.1]){
    for(let j=-3;j<=3;j++)strip(x+j*.161,11.55,.786,.085,.204,.13,light);
    strip(x,11.974,.36,1.74,.093,.958,light);
    strip(x,1.102,.34,1.21,.077,.91,stone);
  }
  unit.dispose();dentil.dispose();pane.dispose();
  const geometry=mergeGeometries(parts,false)!;
  parts.forEach(g=>g.dispose());
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.81}));
  mesh.name='Kuvendi · pediment and window surrounds';
  mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}
