import {BufferGeometry, Color, Float32BufferAttribute, MathUtils, Uint8BufferAttribute} from 'three';

type Point=[number,number,number];
type Ring=[Point,Point,Point,Point];

const lime=0xe5d3b8, stone=0xbfa989, coping=0xf2e1c6;
const iron=0x2e393c, edge=0x526263, panelPaint=0x3d4d4c, brass=0xc89d58;

/**
 * One open gate end. The dressed pier faces the opening at +X, with the
 * metal leaf folded back against the fence. Rotate the opposite end by π.
 * The local box is [-.5,.5] × [0,1] × [-.5,.5] including all ornament.
 */
export function yardGateGeometry(detail:boolean):BufferGeometry {
  const positions:number[]=[],colors:number[]=[],indices:number[]=[];
  const enamel:number[]=[];
  const color=new Color();
  function face(a:Point,b:Point,c:Point,d:Point,tint:number){
    const i=positions.length/3;
    color.setHex(tint);
    // Per-house paint affects only the enamel, preserving stone and brass.
    const painted=tint===iron||tint===edge||tint===panelPaint;
    // Independent vertices keep the edges of the relief crisp under sun.
    for(const [x,y,z] of [a,b,c,d]){
      positions.push(x,y,z);
      enamel.push(painted?255:0);
      // The underside of the projecting cap and the recessed kick plate
      // receive less sky light. Keep pier shading at both LODs. Apply the
      // warm splash/oxide tint only to painted metal, never the brass.
      const foot=1-MathUtils.smoothstep(y,0,.22);
      let exposure=1-.38*foot;
      if(tint===stone&&y>=shoulderY&&y<=.946)
        exposure*=.51+.26*MathUtils.smoothstep(y,shoulderY,.946);
      if(painted&&y<.427&&Math.abs(z)<.069)
        exposure*=.65+.35*MathUtils.smoothstep(Math.abs(z),.042,.069);
      const oxide=painted?foot*.31:0;
      colors.push(color.r*exposure*(1+oxide),color.g*exposure,color.b*exposure*(1-.6*oxide));
    }
    indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  function band(from:Ring,to:Ring,tint:number,omit=-1){
    for(let i=0;i<4;i++){
      if(i===omit)continue;
      const j=(i+1)%4;
      face(from[i],from[j],to[j],to[i],tint);
    }
  }
  // Horizontal section, wound counterclockwise looking down.
  function section(x0:number,x1:number,y:number,z:number):Ring {
    return [[x0,y,z],[x1,y,z],[x1,y,-z],[x0,y,-z]];
  }
  function bar(x0:number,x1:number,y0:number,y1:number,z:number,tint:number,caps=true){
    const a=section(x0,x1,y0,z), b=section(x0,x1,y1,z);
    band(a,b,tint);
    if(caps){
      face(a[3],a[2],a[1],a[0],tint);
      face(...b,tint);
    }
  }

  const shaftRadius=.112, shaftDepth=.416, shoulderY=.918;
  if(!detail){
    // Preserve the opening at body height. Only the rain cap projects
    // into the clearance at the top, as it does on the detailed pier.
    const base=section(.36-shaftRadius,.36+shaftRadius,0,shaftDepth);
    const shoulder=section(.36-shaftRadius,.36+shaftRadius,shoulderY,shaftDepth);
    const cap=section(.22,.5,1,.5);
    band(base,shoulder,lime);
    band(shoulder,cap,stone);
    face(...cap,coping);
    // Spend the same 60 triangles by omitting the buried ends against
    // the pier and the underside of the distant kick plate.
    function beam(low:number,high:number,tint:number,underside:boolean){
      const a=section(-.5,.36-shaftRadius,low,.096), b=section(-.5,.36-shaftRadius,high,.096);
      band(a,b,tint,1);
      if(underside)face(a[3],a[2],a[1],a[0],tint);
      face(...b,tint);
    }
    beam(.047,.427,iron,false);
    beam(.858,.897,edge,true);
    for(const x of [-.467,-.15,.167])bar(x-.033,x+.033,.427,.858,.09,iron,false);
  }else{
    // The plinth, reveal and projecting rain cap share a continuous profile.
    let ring=section(.23,.49,0,.47);
    face(ring[3],ring[2],ring[1],ring[0],stone);
    function course(y:number,r:number,z:number,tint:number){
      const next=section(.36-r,.36+r,y,z);
      band(ring,next,tint);
      ring=next;
    }
    course(.102,.13,.47,stone);
    course(.114,shaftRadius,shaftDepth,coping);
    course(shoulderY,shaftRadius,shaftDepth,lime);
    course(.926,.109,.405,stone);
    course(.946,.13,.466,stone);
    course(.971,.14,.5,lime);
    course(.984,.14,.5,stone);
    course(1,.107,.386,coping);
    face(...ring,coping);

    // Intercom, brass call strip, two hinge straps and the handle.
    bar(.318,.402,.634,.721,.439,iron);
    bar(.328,.392,.652,.662,.447,brass);
    for(const y of [.128,.802])bar(.161,.255,y-.021,y+.021,.113,edge);
    // One U-shaped casting through the stile, with a clear grip on both
    // faces. Join the three sections at mitres without internal faces.
    const grip=(y:number):Point[]=>[
      [-.49,y,.318],[-.345,y,.318],[-.345,y,.227],[-.46,y,.227],
      [-.46,y,-.227],[-.345,y,-.227],[-.345,y,-.318],[-.49,y,-.318]
    ];
    const lower=grip(.519),upper=grip(.541);
    for(let i=0;i<8;i++){
      const j=(i+1)%8;
      face(lower[i],lower[j],upper[j],upper[i],brass);
    }
    for(const [a,b,c,d] of [[0,1,2,3],[0,3,4,7],[4,5,6,7]]){
      face(upper[a],upper[b],upper[c],upper[d],brass);
      face(lower[d],lower[c],lower[b],lower[a],brass);
    }

    bar(-.5,-.463,.047,.897,.096,iron);
    bar(.163,.2,.047,.897,.096,iron);
    // Rail ends are buried in the stiles. Reuse those triangles for
    // the two grips while staying inside the original mesh budget.
    for(const [lo,hi] of [[.047,.072],[.403,.427],[.874,.897]]){
      const a=section(-.463,.163,lo,.084),b=section(-.463,.163,hi,.084);
      face(a[0],a[1],b[1],b[0],edge);
      face(a[2],a[3],b[3],b[2],edge);
      face(a[3],a[2],a[1],a[0],edge);
      face(...b,edge);
    }
    for(let i=-2;i<=2;i++){
      const x=-.15+i*.104;
      bar(x-.009,x+.009,.427,.874,.032,iron,false);
    }

    // Raised panel with a bevel and recessed moulding on both faces.
    for(const side of [-1,1]){
      function panel(inset:number,depth:number):Ring {
        const x=.313-inset, y=.2375, h=.1655-inset*.62, z=side*depth;
        const l=-.15-side*x,r=-.15+side*x;
        return [[l,y-h,z],[r,y-h,z],[r,y+h,z],[l,y+h,z]];
      }
      const a=panel(0,.042), b=panel(.032,.042);
      const c=panel(.047,.069),d=panel(.059,.052);
      band(a,b,iron);
      band(b,c,edge);
      band(c,d,iron);
      face(...d,panelPaint);
    }
    // Two punched lozenges. Solid inner and outer edges keep the crest
    // readable from the pavement and the garden with front-face culling.
    for(const x of [-.254,-.046]){
      function lozenge(z:number,w:number,h:number):Ring {
        return [[x-w,.647,z],[x,.647-h,z],[x+w,.647,z],[x,.647+h,z]];
      }
      const a=lozenge(-.045,.104,.085),b=lozenge(.045,.104,.085);
      const c=lozenge(-.045,.086,.071),d=lozenge(.045,.086,.071);
      band(a,b,edge);
      band(d,c,iron);
      band(b,d,brass);
      band(c,a,brass);
    }
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
  geometry.setAttribute('enamel',new Uint8BufferAttribute(enamel,1,true));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
