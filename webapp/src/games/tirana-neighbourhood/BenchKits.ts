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
      const y=pos.getY(i);
      let gain=(.73+.27*Math.min(1,Math.max(0,y)*3))*(.93+.1*normal.getY(i));
      if(finish===1){
        // Exposed end cuts absorb more stain. The eased edges polish lighter
        // than the broad faces as the finish wears.
        if(Math.abs(normal.getX(i))>.99)gain*=.74;
        else if(Math.min(Math.abs(normal.getY(i)),Math.abs(normal.getZ(i)))>.45)gain*=1.22;
      }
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
  const iron=metal?0x495c60:0x374e48;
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
    const boardZ=(y:number)=>postZ+(y-postY)*Math.tan(tilt)-(postDepth+boardDepth)/2/Math.cos(tilt);
    // Hex heads and flared sockets are always mounted flush. Omit the
    // hidden base cap before merging them with the rest of the kit.
    function fitting(x:number,y:number,z:number,top:number,base:number,h:number,colour:number,angle=0){
      const g=new T.CylinderGeometry(top,base,h,6);
      g.setIndex(new T.BufferAttribute(g.index!.array.slice(0,g.groups[2].start),1));
      add(g.translate(0,h/2,0).rotateX(angle).translate(x,y,z),colour);
    }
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
        // The plate, anchors and lower end of the leg all sit within the
        // rigid 44 mm portion of the shared colour/depth support shader.
        box(x,.009,z,.132,.018,.15,iron);
        for(const offset of [-.047,.047])fitting(x+offset,.018,z,.01,.013,.012,0x89908b);
        box(x,.204,z,.058,.372,.058,iron);
      }
      box(x,.409,0,.084,.059,.54,iron);
      if(!back)continue;
      box(x,postY,postZ,.057,.495,postDepth,iron,tilt);
      // Seat the sockets on solid slats. The old tube crossed two open
      // joints, cutting into both neighbours at the tilted backrest.
      const footZ=metal?-2.5*pitch:-2*pitch;
      const backY=.73+Math.sin(tilt)*boardDepth/2,backZ=boardZ(.73)-Math.cos(tilt)*boardDepth/2;
      const socket=metal?.024:.033;
      fitting(x,.478,footZ,.022,socket,.016,0x65716b);
      fitting(x,backY,backZ,.022,socket,.016,0x65716b,tilt-Math.PI/2);
      const rail=new T.CatmullRomCurve3([
        new T.Vector3(x,.484,footZ),new T.Vector3(x,.615,footZ),
        new T.Vector3(x,.694,footZ+.055),new T.Vector3(x,.735,.055),new T.Vector3(x,backY,backZ-.006)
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
        const z=boardZ(y);
        // The metal socket needs 48 mm of flat face after the two 3 mm
        // chamfers. Keep a 15 mm opening between its narrower strips.
        slat(y,z,.35/levels-(metal?.015:.019),boardDepth,colours[(i+2)%colours.length],tilt);
        if(!metal&&i!==1)for(const side of [-1,1]){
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
