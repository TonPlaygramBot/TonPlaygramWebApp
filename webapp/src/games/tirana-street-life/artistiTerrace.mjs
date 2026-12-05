import {segmentDistance} from '../tirana-city-source/sourceCore.mjs';

export const ARTISTI_TERRACE_REFERENCE = 'https://www.google.com/maps/@?api=1&map_action=pano&pano=2fMbid_QNhDdKut108zoEA&heading=272&pitch=4';
const SITE_ID = 'node/4568794865';
const HOST_ID = '562087857';
const WIDTH = 4.9;
const DEPTH = 3.3;
const CENTRE_DEPTH = 2.45;

export function isArtistiTerraceSite(site) {
 return site?.id === SITE_ID && String(site.buildingId) === HOST_ID
  && site.street === 'Rruga e Elbasanit' && site.kind === 'cafe' && site.terrace === true
  && [site.x, site.z, site.yaw].every(Number.isFinite);
}

/** A compact, original in-game interpretation, not a survey of the venue.
 * The two furniture bays and shallow raised deck fit the mapped forecourt;
 * the central entrance stays open. No street, terrain or collision changes. */
export function artistiTerraceModel(world, site, {clear, blocked = () => false, avoid = () => false}) {
 if (!isArtistiTerraceSite(site) || world.origin?.[0] !== 41.3275 || world.origin?.[1] !== 19.8188
     || !world.buildings.some(b => String(b.id) === HOST_ID)) return null;
 const s = Math.sin(site.yaw), c = Math.cos(site.yaw);
 const at = (u,v) => ({x:site.x+c*u+s*(v+CENTRE_DEPTH),z:site.z-s*u+c*(v+CENTRE_DEPTH)});
 const centre = at(0,0);
 const walks = world.roads.filter(r => r.walk && segmentDistance(centre.x,centre.z,r.a,r.b) < 14);
 // Overlapping 0.46 m circles cover even the corners of this rectangular visual.
 // Keeping a 1.2 m gap in the planting also leaves the central steps visible.
 for (let i=0;i<=10;i++) for (let j=0;j<=7;j++) {
  const {x,z}=at(WIDTH*(i/10-.5), DEPTH*(j/7-.5));
  const pad=.46;
  if (!clear({x,z},pad) || blocked(x,z,pad) || avoid(x,z,pad)
      || walks.some(r => segmentDistance(x,z,r.a,r.b)<(r.w??2.4)/2+pad)) return null;
 }

 const parts=[];
 const add=(shape,color,p,scale)=>parts.push({shape,color,p,s:scale});
 const box=(color,x,y,z,w,h,d)=>add('box',color,[x,y,z],[w,h,d]);
 const tube=(color,x,y,z,r,h)=>add('cylinder',color,[x,y,z],[r,h,r]);
 const cone=(color,x,y,z,r,h)=>add('cone',color,[x,y,z],[r,h,r]);

 // Dark stone plinth and shallow central stair against the raised terrace.
 box(0x4b4742,0,.08,-.19,WIDTH,.42,2.9);
 box(0x796f61,0,.29,-.19,WIDTH,.055,2.9);
 box(0x5c534a,0,-.045,1.45,1.27,.19,.4);
 box(0x706253,0,.052,1.32,1.27,.235,.31);
 for(const u of [-1.51,1.51]) {
  const canopyR=.89;
  tube(0x665747,u,.34,-.34,.22,.10);
  tube(0xa99b80,u,1.41,-.34,.033,2.15);
  tube(0xbc9471,u,2.385,-.34,canopyR,.026);
  cone(u<0?0x762c30:0x833237,u,2.55,-.34,canopyR,.34);
  box(0xd4b698,u,2.378,-.34,.022,.03,1.61);
  box(0xd4b698,u,2.378,-.34,1.61,.03,.022);
  tube(0x392e26,u,.74,-.34,.053,.78);
  tube(0x926347,u,1.08,-.34,.37,.067);

  // Two side chairs in each bay keep the front edge open.
  for(const z of [-1.035,.31]) {
   box(0x78533b,u,.75,z,.4,.055,.39);
   const back=z<0?-.17:.17;
   box(0x583c2c,u,.997,z+back,.4,.09,.055);
   for(const a of [-.165,.165]) {
    box(0x4e3c30,u+a,.565,z-back,.035,.36,.035);
    box(0x4e3c30,u+a,.69,z+back,.035,.61,.035);
   }
  }
  box(0x3e443d,u,.45,1.05,1.34,.32,.32);
  box(0x5b5f52,u,.617,1.05,1.38,.05,.35);
  for(const [i,dx] of [-.44,-.21,0,.22,.44].entries()) {
   const plant=[0x59682f,0x3d572f,0x526840][i%3];
   tube(0x544932,u+dx,.64,1.05,.034,.19);
   cone(plant,u+dx,.81+(i%2)*.055,1.05,.135,.36+(i%2)*.12);
  }
 }
 return {...centre,id:'artisti-terrace-review',yaw:site.yaw,type:'cafe-outdoor',parts,signs:[]};
}
