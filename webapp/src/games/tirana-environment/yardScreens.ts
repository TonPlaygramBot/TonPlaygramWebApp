import {Color} from 'three';
import {groundHeight} from '../tirana-east/terrainCore.mjs';

/** Existing door and window coordinates in the facade frame. */
export type WindowFront = {
  seed:number; x:number; z:number; nx:number; nz:number; depth:number;
  high:number; landing:number; center:number; pitch:number; length:number;
  top:number; glassY:number; glassH:number; glassWidth:number;
};

const cloth=[0x456952,0xa04d35,0x446a79,0xad7835,0x65393e,0x485858];
const iron=0x313c3c, linen=0xeee1c2;
const swatches=new Map<number,Color>();

// A patterned drop shade, two folding shutters or a roll blind. Shapes and
// colours are original local art, independent of street or house identity.
export function appendWindowFront(front:WindowFront, x0:number, z0:number,
  positions:number[], colors:number[]) {
  const {seed,x,z,nx,nz,depth,high,landing,center,pitch,length,top,glassY,glassH,glassWidth}=front;
  const base=groundHeight(x,z), half=glassWidth/2;
  const bottom=glassY-glassH/2, lintel=glassY+glassH/2;
  const width=Math.min(length/2-.30-center,center-landing/2-.16,pitch-half-.22);
  if (!(width>half+.07 && bottom>.28 && lintel+.13<top)) return;

  // Local +Z faces the street, local +X lies along the wall. Derive all
  // brackets, folds and highlights in metres so both ring windings agree.
  function vertex(u:number,y:number,d:number,color:number,k:number) {
    positions.push((x-x0)+u*nz+d*nx,base+y,(z-z0)-u*nx+d*nz);
    let rgb=swatches.get(color);
    if(!rgb)swatches.set(color,rgb=new Color(color));
    colors.push(Math.min(255,Math.round(rgb.r*255*k)),Math.min(255,Math.round(rgb.g*255*k)),
      Math.min(255,Math.round(rgb.b*255*k)));
  }
  // One strip between two horizontal edges. Separate top and bottom tint
  // allow soft self-shadow without a light or additional material.
  function band(x1:number,x2:number,y1:number,y2:number,z1:number,z2:number,
    color:number,low=1,upper=1) {
    vertex(x1,y1,z1,color,low); vertex(x2,y1,z1,color,low); vertex(x2,y2,z2,color,upper);
    vertex(x1,y1,z1,color,low); vertex(x2,y2,z2,color,upper); vertex(x1,y2,z2,color,upper);
  }

  const palette=cloth[(seed>>>7)%cloth.length];
  const style=(seed>>>11)%4, reach=Math.min(.72,depth-1.10);
  const trim=style===2 && reach>.29 && glassH>.95 ? 'awning' :
    style<2 && width-half>.36 ? 'shutters' : 'roller';
  // Render a narrow shaded cornice over the front wall and a pair of
  // limewashed corner bands below it. Stop short of the existing downpipe.
  const edge=length/2-.018;
  if(top-Math.max(high+.17,lintel+.17)>.17) {
    band(-edge,edge,top-.14,top-.08,.014,.092,0x8b7460,.55,.88);
    band(-edge,edge,top-.08,top,.092,.092,linen,.89,1.03);
    for(const side of [-1,1]) {
      const end=side*edge, inner=end-side*.235;
      band(inner,end,.15,top-.14,.019,.019,0xd4c2a6,.65,1);
      band(inner,end,.06,.35,.027,.027,0xaa9983,.55,1);
    }
  }

  for(const side of [-1,1]) {
    const u=side*center;
    const variant=(seed>>>(side===1?16:20))&7;
    const left=u-half, right=u+half;
    // Two folded lace curtains, a narrow transom and a shaded roller box.
    // Leave the centre transparent to preserve the existing lit glass.
    for(const sign of [-1,1]){
      const start=u+sign*(half-.022);
      const span=-sign*half*(.23+.028*variant);
      for(let i=0;i<3;i++){
        const a=start+span*i/3, b=a+span/3;
        band(a,b,bottom+.016,lintel-.016,.075,.075,linen,i===1?.33:.72,i===1?.16:.47);
      }
    }
    const bar=lintel-.23*glassH;
    band(left,right,bar,bar+.039,.088,.088,0xebe1d1,.72,1);
    const extent=Math.min(width,half+.16);
    band(u-extent,u+extent,lintel+.027,lintel+.12,.136,.136,0x856d57,.52,.92);
    band(u-extent,u+extent,lintel+.12,lintel+.12,.136,.018,linen);
    if(trim==='awning'){
      // Sloping fabric has a stitched stripe, a distinct vertical valance,
      // two closed end cheeks and a thin rail under the fabric.
      const highY=lintel+.09, lowY=highY-.49*reach;
      const lowEdge=lowY-.105, edge=u-extent;
      const stripe=extent*2/11;
      for(let i=0;i<11;i++){
        const a=edge+stripe*i, b=a+stripe;
        const c=i%2 ? linen : palette;
        band(a,b,lowY,highY,reach,.14,c,1.12,.78);
        band(a,b,lowEdge,lowY,reach,reach,c,.78,.96);
      }
      for(const at of [u-extent,u+extent]){
        vertex(at,lowY,reach,palette,.67);
        vertex(at,highY,.14,palette,.46);
        vertex(at,lowY,.14,palette,.52);
      }
      band(u-extent,u+extent,lowEdge-.015,lowEdge+.018,reach+.002,reach+.002,iron);
    }else if(trim==='shutters'){
      // A jamb hinge and a partly opened painted leaf on either side.
      // The blade and the projecting louvres share the same plane angle.
      const wing=Math.min(half-.035,width-half-.104);
      const pivot=.153, tip=Math.min(.38,depth-1.10,.23+variant*.021);
      for(const sign of [-1,1]){
        const mount=u+sign*(half+.084), outer=mount+sign*wing;
        const color=style===0 ? 0x63725c : palette;
        function strip(a:number,b:number,y1:number,y2:number,d:number,tone:number,k:number){
          const p=mount+(outer-mount)*a, q=mount+(outer-mount)*b;
          const r=pivot+(tip-pivot)*a+d, s=pivot+(tip-pivot)*b+d;
          vertex(p,y1,r,tone,k); vertex(q,y1,s,tone,k); vertex(q,y2,s,tone,k*.73);
          vertex(p,y1,r,tone,k); vertex(q,y2,s,tone,k*.73); vertex(p,y2,r,tone,k*.73);
        }
        strip(0,1,bottom,lintel,0,color,.58);
        for(const at of [bottom+.22,lintel-.24]) {
          band(mount-sign*.085,mount+sign*.067,at,at+.053,pivot+.018,pivot+.018,iron);
        }
        const spacing=(glassH-.156)/7;
        for(let i=0;i<7;i++) {
          const y=bottom+.077+spacing*i;
          strip(.102,.898,y,y+spacing*.83,.013,color,1.21);
        }
      }
    }else{
      const drop=(.12+.048*variant)*glassH;
      band(left,right,lintel-drop,lintel,.122,.122,palette,.98,.54);
      const slats=Math.ceil(drop/.069);
      for(let i=0;i<slats;i++){
        const y=lintel-drop+drop*i/slats;
        band(left,right,y,y+.019,.134,.134,iron,.92,.66);
      }
    }
  }
  return trim;
}
