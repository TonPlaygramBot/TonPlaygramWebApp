import {roadRing} from './roadSurfaceCore.mjs';

// Reviewed OpenStreetMap sidewalk segments and the parallel asphalt
// segments they touch. Never infer a sidewalk from proximity alone.
// The five curved spans run in the opposite order to their carriageway.
const pairs=new Map([
  ['1244237890:0',['725394223:0']], // Rruga Nazmi Rushiti
  ['1338914863:0',['28098412:0']], // Rruga e Shkodrës
  ['1303989575:0',['550645744:0']], // Rruga e Elbasanit
  ['1349098675:0',['1305137459:3','1305137459:4']],
  ['1349098675:1',['1305137459:2','1305137459:3']],
  ['1349098675:2',['1305137459:1','1305137459:2']],
  ['1349098675:3',['1305137459:1']],
  ['1349098675:4',['1305137459:0','1305137459:1']]
]);
const deck=r=>r?.bridge&&!r.tunnel&&Number(r.layer??r.tags?.layer)===1;

// Both top meshes cut against the actual road edges. Allow 4 mm for
// Float32 rounding at city scale. Never narrow the entire 159 m Shkodrës
// path to fix its first 34 m, or move the pedestrian-side edge.
export function reviewedBridgePavingFor(roads,enabled=false) {
  if(!enabled)return ()=>undefined;
  const byId=new Map(),cuts=new Map();
  for(const r of roads)if(r.id&&deck(r))byId.set(r.id,r);
  for(const [id,hosts] of pairs){
    const path=byId.get(id);
    if(!path?.walk||path.tags?.footway!=='sidewalk'||!(path.w>0))continue;
    const dx=path.b[0]-path.a[0],dz=path.b[1]-path.a[1],length=Math.hypot(dx,dz);
    if(!(length>1))continue;
    // Require all hosts to leave the same outer strip at least 1.2 m
    // wide. A changed grade, crossing or missing span invalidates the fit.
    const side=([x,z])=>((x-path.a[0])*dz-(z-path.a[1])*dx)/length;
    const masks=[];
    for(const host of hosts){
      const road=byId.get(host);
      if(!road||road.walk||!(road.w>0))break;
      const mask=roadRing(road,road.w+.008,.064);
      if(!mask)break;
      masks.push(mask);
    }
    if(masks.length!==hosts.length)continue;
    const offsets=masks.flat().map(side),half=path.w/2;
    const clear=Math.max(Math.min(...offsets),-Math.max(...offsets));
    if(clear<half&&half+clear>1.2)cuts.set(path,masks);
  }
  return r=>cuts.get(r);
}
