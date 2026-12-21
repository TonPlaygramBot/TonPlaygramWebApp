import {roadRing} from './roadSurfaceCore.mjs';

// A same-deck, explicitly mapped sidewalk, not a crossing. The full
// pedestrian ribbon remains in WORLD for navigation. Clip only its
// presentation against the surveyed parallel carriageway edge.
const SIDEWALK_ID='1244237890:0', CARRIAGEWAY_ID='725394223:0';
const isSidewalk=r=>r?.id===SIDEWALK_ID&&r.walk&&r.bridge&&!r.tunnel&&
  r.tags?.footway==='sidewalk'&&Number(r.layer??r.tags.layer)===1;
const isCarriageway=r=>r?.id===CARRIAGEWAY_ID&&!r.walk&&r.bridge&&!r.tunnel&&
  Number(r.layer??r.tags?.layer)===1;

export function reviewedBridgePavingFor(roads,enabled=false) {
  if(!enabled)return ()=>undefined;
  const path=roads.find(isSidewalk),asphalt=roads.find(isCarriageway),ring=asphalt&&roadRing(asphalt);
  if(!path||!ring)return ()=>undefined;
  const dx=path.b[0]-path.a[0],dz=path.b[1]-path.a[1],length=Math.hypot(dx,dz);
  if(!(length>1&&path.w>0))return ()=>undefined;
  const nx=dz/length,nz=-dx/length;
  const side=(x,z)=>(x-path.a[0])*nx+(z-path.a[1])*nz;
  const boundary=Math.max(...ring.map(([x,z])=>side(x,z)))+.004;
  const outer=path.w/2,width=outer-boundary;
  if(!(boundary>-outer&&boundary<outer&&width>1.2))return ()=>undefined;
  const shift=(outer+boundary)/2;
  const shape=Object.freeze({
    width, ox:nx*shift, oz:nz*shift
  });
  return r=>r===path?shape:undefined;
}
