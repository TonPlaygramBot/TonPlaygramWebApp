import {wallWorldMask} from './perimeterWallCore.mjs';

const RAIL=0.048, DEPTH=0.055, PARKED_RECESS=.32;
const STYLE=Object.freeze({
  charcoal:Object.freeze({frame:0x25292b,fill:0x353a3d,accent:0x626768,masonry:0xb4a89a}),
  timber:Object.freeze({frame:0x26292b,fill:0x8a6043,accent:0xb48864,masonry:0xd0c2af}),
  olive:Object.freeze({frame:0x3e493f,fill:0x526254,accent:0x667668,masonry:0xc2b29d})
});
export const GATE_FINISHES=Object.freeze(Object.keys(STYLE));
export const STAGING_RESIDENTIAL_GATES=Object.freeze([]);

/** Original, dimensioned gate detail. A wing's outer edge is at x = +- clearWidth / 2.
 * There is deliberately no geometry in the clear opening. All parts are visual-only. */
export function parkedGateParts(clearWidth,height,style='charcoal'){
  const c=STYLE[style];
  if(!c||!Number.isFinite(clearWidth)||clearWidth<.9||clearWidth>5.2||
     !Number.isFinite(height)||height<1.2||height>2.1)return [];
  const out=[];
  const part=(side,key,x,y,z,w,h,d,color,metal=0)=>out.push({side,key,x:side*x,y,z,w,h,d,color,metal});
  const half=clearWidth/2,wing=clearWidth/2-.09,pier=.23;
  for(const side of [-1,1]){
    const seam=half+.08, left=half+.13, right=left+wing, center=(left+right)/2, bottom=.10,top=height-.04;
    part(side,'pier',half+.24,(height+.06)/2,.03,pier,height+.06,.30,c.masonry,0);
    part(side,'pier-cap',half+.24,height+.075,.03,.27,.065,.34,c.masonry,0);
    part(side,'hinge-plate',seam,.38,.19,.07,.13,.06,c.accent,.50);
    part(side,'hinge-plate',seam,height-.34,.19,.07,.13,.06,c.accent,.50);
    for(const end of [left,right])part(side,'upright',end,(top+bottom)/2,PARKED_RECESS,RAIL,top-bottom,DEPTH,c.frame,.55);
    for(const y of [bottom,top])part(side,'frame-rail',center,y,PARKED_RECESS,wing+RAIL,RAIL,DEPTH,c.frame,.55);
    if(style==='charcoal'){
      part(side,'kick-plate',center,bottom+.22,PARKED_RECESS,wing-.045,.37,.026,c.fill,.45);
      part(side,'middle-rail',center,top-.24,PARKED_RECESS,wing,.035,.041,c.frame,.55);
      const slots=Math.ceil(wing/.13);
      for(let i=1;i<slots;i++)
        part(side,'steel-picket',left+wing*i/slots,(top+bottom+.39)/2,PARKED_RECESS,.024,top-bottom-.39,.024,c.fill,.54);
    }else if(style==='timber'){
      const count=Math.ceil(wing/.17),pitch=wing/count;
      for(let i=0;i<count;i++)
        part(side,'timber-slat',left+(i+.5)*pitch,(top+bottom)/2,PARKED_RECESS,pitch-.013,top-bottom-.02,.028,i%4===2?c.accent:c.fill,0);
      part(side,'wood-stretcher',center,bottom+.38,PARKED_RECESS-.024,wing,.055,.035,c.frame,.50);
    }else{
      const bars=Math.ceil(wing/.115);
      for(let i=1;i<bars;i++)part(side,'mesh-vertical',left+wing*i/bars,(top+bottom)/2,PARKED_RECESS,.013,top-bottom,.013,c.fill,.40);
      for(let y=bottom+.17;y<top-.07;y+=.17)part(side,'mesh-horizontal',center,y,PARKED_RECESS+.01,wing,.012,.013,c.accent,.40);
    }
    part(side,'latch-backplate',right-.115,1.01,PARKED_RECESS-.047,.065,.112,.015,c.accent,.56);
    part(side,'latch-pull',right-.115,1.02,PARKED_RECESS-.071,.045,.07,.028,c.frame,.52);
  }
  return out;
}

/** This intentionally refuses provisional house placement unless the gate node,
 * both mapped wall flanks, and the property side survive independent review.
 * A named neighborhood, nearest panorama, or generic gate tag is not enough. */
export function planParkedResidentialGate(spec,world,excluded){
  if(!spec||spec.review!=='matched-dated-public-view'||spec.landUse!=='ordinary-residential'||
    !Number.isSafeInteger(spec.osmGateNode)||spec.osmGateNode<=0||
    !Array.isArray(spec.sourceWays)||spec.sourceWays.length!==2||
    !spec.sourceWays.every(n=>Number.isSafeInteger(n)&&n>0)||spec.conflictingUse===true||
    !Array.isArray(spec.center)||spec.center.length!==2||!spec.center.every(Number.isFinite)||
    !Array.isArray(spec.alignment)||spec.alignment.length!==2||!spec.alignment.every(Number.isFinite)||
    ![1,-1].includes(spec.propertySide)||
    ![spec.leftMappedRun,spec.rightMappedRun].every(Number.isFinite))return null;
  const [cx,cz]=spec.center,[ax,az]=spec.alignment,len=Math.hypot(ax,az),parts=parkedGateParts(spec.clearWidth,spec.height,spec.style);
  if(!parts.length||len<.99||len>1.01)return null;
  const dx=ax/len,dz=az/len, side=spec.propertySide;
  const X=(x,z)=>[cx+dx*x-dz*side*z,cz+dz*x+dx*side*z];
  const clear=wallWorldMask(world),half=spec.clearWidth/2;
  for(const hand of [-1,1]){
    const items=parts.filter(p=>p.side===hand);
    const low=Math.min(...items.map(p=>Math.abs(p.x)-p.w/2));
    const high=Math.max(...items.map(p=>Math.abs(p.x)+p.w/2));
    if(low<=half||high-half>(hand===-1?spec.leftMappedRun:spec.rightMappedRun))return null;
  }
  for(const p of parts){
    const a=X(p.x-p.w/2,p.z),b=X(p.x+p.w/2,p.z), width=p.d;
    // Verify only the decorative footprint; the entrance itself remains outside every mesh.
    if(!clear(a,b,width))return null;
    if(excluded){
      const n=Math.max(1,Math.ceil(p.w/.4));
      for(let i=0;i<=n;i++){const t=i/n;if(excluded(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,width/2+.42))return null;}
    }
  }
  return {parts,center:[cx,cz],yaw:Math.atan2(-dz,dx),propertySide:side};
}
