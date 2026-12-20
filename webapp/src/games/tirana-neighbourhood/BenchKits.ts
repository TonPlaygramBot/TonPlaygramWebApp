import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const BENCH_FINISHES=['timber','timber-flat','stone','stone-flat','metal','metal-flat'] as const;
export const BENCH_WIDTH=1.65;

/** The original Tirana bench's width, seat height and local -Z facing are
 * retained. A kit contains an entire seat in one geometry, including its
 * shading. Material/seat tags select the kit independently of camera range. */
export function benchKit(style:number) {
  const back=style%2===0,stone=style===2||style===3,metal=style>=4;
  const parts:T.BufferGeometry[]=[];
  function add(g:T.BufferGeometry,colour:number,finish=0){
    const geo=g.index?g.toNonIndexed():g;
    if(g!==geo)g.dispose();
    const pos=geo.getAttribute('position'),normal=geo.getAttribute('normal');
    const rgb=new Float32Array(pos.count*3),tint=new T.Color(colour);
    for(let i=0;i<pos.count;i++){
      // Soft contact shade is present even when shadow cascades are off.
      const y=pos.getY(i),gain=(.73+.27*Math.min(1,Math.max(0,y)*3))*(.93+.1*normal.getY(i));
      rgb[3*i]=tint.r*gain;rgb[3*i+1]=tint.g*gain;rgb[3*i+2]=tint.b*gain;
    }
    geo.setAttribute('color',new T.BufferAttribute(rgb,3));
    geo.setAttribute('benchFinish',new T.Uint8BufferAttribute(new Uint8Array(pos.count).fill(finish),1));
    parts.push(geo);
  }
  const box=(x:number,y:number,z:number,w:number,h:number,d:number,colour:number,angle=0)=>{
    add(new T.BoxGeometry(w,h,d).rotateX(angle).translate(x,y,z),colour);
  };
  const slab=(x:number,y:number,z:number,w:number,h:number,d:number,colour:number)=>{
    add(new RoundedBoxGeometry(w,h,d,1,.018).translate(x,y,z),colour,2);
  };
  // A small chamfer catches light without the cost of rounding all six
  // sides of each slat. Keep the top, end positions and post contact plane.
  function slat(y:number,z:number,h:number,d:number,colour:number,angle=0){
    const a=d/2,b=h/2,r=metal ? .003 : .005;
    const outline=new T.Shape();
    outline.moveTo(-a+r,-b);outline.lineTo(a-r,-b);outline.lineTo(a,-b+r);
    outline.lineTo(a,b-r);outline.lineTo(a-r,b);outline.lineTo(-a+r,b);
    outline.lineTo(-a,b-r);outline.lineTo(-a,-b+r);outline.closePath();
    const g=new T.ExtrudeGeometry(outline,{depth:BENCH_WIDTH,bevelEnabled:false});
    g.translate(0,0,-BENCH_WIDTH/2).rotateY(Math.PI/2).rotateX(angle).translate(0,y,z);
    add(g,colour,metal?3:1);
  }
  const iron=metal?0x3c4d52:0x283d39;
  if(stone){
    // Cut limestone courses with a shadow joint and a recessed foundation.
    slab(0,.105,0,1.45,.21,.45,0x989489);
    slab(0,.291,0,1.62,.162,.55,0xc3bcae);
    box(0,.38,0,1.56,.022,.493,0x877f70);
    slab(0,.436,0,1.65,.094,.56,0xe3dbcd);
    if(back){
      slab(0,.646,.214,1.626,.356,.116,0xc9c1b1);
      slab(0,.838,.214,1.65,.046,.134,0xe3dbcd);
    }
  }else{
    const wood=[0x9c5935,0xab6438,0xbf7945,0xae633b,0x985335];
    const colours=metal?[0x557072,0x647d7e]:wood;
    const tilt=.152,postY=.652,postZ=.263,postDepth=.06,boardDepth=.042;
    const n=metal?8:5,pitch=.55/n;
    for(let j=0;j<n;j++){
      slat(.457,(j+.5)*pitch-.275,.042,pitch-.013,colours[j%colours.length]);
    }
    // The backless timber seat also serves the narrow path-side pads
    // at Rinia. Inset the legs symmetrically so the whole 150 mm plate
    // fits within the 205 mm available from the centreline to the path.
    const legOffset=style===1 ? .12 : .185;
    for(const side of [-1,1]){
      const x=.615*side;
      for(const z of [-legOffset,legOffset]){
        box(x,.022,z,.132,.044,.15,iron);
        box(x,.21,z,.058,.36,.058,iron);
      }
      box(x,.409,0,.084,.059,.54,iron);
      if(!back)continue;
      box(x,postY,postZ,.057,.495,postDepth,iron,tilt);
      // Bent metal arms with rounded front corners, set outside the slats.
      const rail=new T.CatmullRomCurve3([
        new T.Vector3(x,.462,-.169),new T.Vector3(x,.608,-.177),
        new T.Vector3(x,.673,-.124),new T.Vector3(x,.681,.069),new T.Vector3(x,.671,.245)
      ]);
      add(new T.TubeGeometry(rail,8,.021,6,false),iron);
    }
    box(0,.353,0,1.27,.058,.052,iron);
    if(back){
      const levels=metal?5:3;
      for(let i=0;i<levels;i++){
        // Each board meets the tilted post on the same plane, independent
        // of slat count. Measure the setback along the face normal.
        const y=.555+(i+.5)*.35/levels;
        const z=postZ+(y-postY)*Math.tan(tilt)-(postDepth+boardDepth)/2/Math.cos(tilt);
        slat(y,z,.35/levels-.019,boardDepth,colours[(i+2)%colours.length],tilt);
        if(!metal)for(const side of [-1,1]){
          add(new T.CylinderGeometry(.012,.012,.012,6).rotateX(Math.PI/2+tilt)
            .translate(side*.615,y+Math.sin(tilt)*boardDepth/2,z-Math.cos(tilt)*boardDepth/2),0xd0c3a4,3);
        }
      }
    }
  }
  const geometry=mergeGeometries(parts)!;
  for(const g of parts)g.dispose();
  geometry.computeBoundingBox();
  return geometry;
}
