import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Local Z is always the outward normal. All surfaces share one material and
 * are instanced as a complete panel, including the shadow under the reveal. */
function kit(){
  const parts:T.BufferGeometry[]=[];
  function add(g:T.BufferGeometry,colour:number,shade=0){
    const position=g.getAttribute('position'),rgb=new Float32Array(position.count*3);
    const tint=new T.Color(colour);
    for(let i=0;i<position.count;i++){
      const gain=1+shade*position.getY(i);
      rgb[3*i]=tint.r*gain;rgb[3*i+1]=tint.g*gain;rgb[3*i+2]=tint.b*gain;
    }
    g.setAttribute('color',new T.BufferAttribute(rgb,3));parts.push(g);
  }
  function box(x:number,y:number,z:number,w:number,h:number,d:number,colour:number,shade=0){
    add(new T.BoxGeometry(w,h,d).translate(x,y,z),colour,shade);
  }
  function finish(){
    const geometry=mergeGeometries(parts)!;
    parts.forEach(g=>g.dispose());
    return geometry;
  }
  return {add,box,finish};
}

/** This 2.4 × 1.7 m reference bay scales to the host window rhythm. */
export function classroomBay(){
  const {box,finish}=kit();
  const ivory=0xeee8d9,bronze=0x505a58;
  box(0,-.025,.076,2.4,1.7,.06,0x827d73);
  box(0,0,.106,2.3,1.59,.054,bronze);
  box(0,.005,.143,2.18,1.47,.028,0x54707e,1.04);
  box(0,.535,.159,2.17,.371,.012,0x74929d,.55);
  box(0,-.068,.16,2.17,.103,.012,0x607781);
  for(const side of [-1,1]){
    box(1.135*side,0,.147,.095,1.61,.116,ivory);
    box(.625*side,0,.168,.057,1.56,.085,ivory);
    box(0,.781*side,.152,2.29,.078,.09,ivory);
  }
  box(0,.322,.165,2.24,.058,.088,ivory);
  box(0,-.844,.168,2.4,.077,.265,0xc7baaa);
  box(0,.84,.13,2.4,.071,.202,0xe0d9c6);
  return finish();
}

/** Original enamel artwork for the narrow piers between nursery windows. */
export function nurseryLandscape(){
  const {add,box,finish}=kit();
  box(0,0,.13,1,1,.026,0x86ced2);
  add(new T.CircleGeometry(.141,24).scale(1,.78,1).translate(.204,.219,.156),0xffce48);
  function hill(x:number,y:number,rx:number,ry:number,depth:number,colour:number){
    const points:number[]=[];
    for(let i=0;i<=20;i++){
      const u=i/20-.5;
      points.push(u,-.5,depth,u,y+ry*Math.sqrt(Math.max(0,1-((u-x)/rx)**2)),depth);
    }
    const geo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(points,3));
    const triangles:number[]=[];
    for(let i=0;i<40;i+=2)triangles.push(i,i+2,i+1,i+2,i+3,i+1);
    geo.setIndex(triangles);geo.computeVertexNormals();
    geo.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(points.length/3*2),2));
    add(geo,colour);
  }
  hill(-.34,-.31,.7,.422,.16,0xf4aa47);
  hill(.38,-.4,.92,.403,.177,0x25716b);
  for(const [x,y] of [[-.31,.164],[-.135,.287]]){
    for(const side of [-1,1]){
      add(new T.BoxGeometry(.091,.017,.012).rotateZ(side*.33).translate(x+.04*side,y,.175),0xfff3db);
    }
  }
  return finish();
}
