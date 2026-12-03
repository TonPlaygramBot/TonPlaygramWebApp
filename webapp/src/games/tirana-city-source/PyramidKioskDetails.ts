import type {ReferenceProfile} from './profiles.mjs';
import type {FacadeEdge} from './sourceCore.mjs';

type Wall=(e:FacadeEdge,color:number,u:number,y:number,w:number,h:number,d:number,offset?:number)=>void;

/** Photo-inspired public-facing details for the single named Mon Chéri host.
 * A June 2026 street panorama supports the visible NW facade; the other
 * elevations stay simple. Roof furniture, signs and access are separate. */
export function pyramidKioskDetails(p:ReferenceProfile,edges:FacadeEdge[],wall:Wall):boolean{
 if(p.style!=='pyramid-mon-cheri')return false;
 const height=p.shellHeight??3.25;
 for(const e of edges){
  wall(e,p.trim,e.length/2,height-.10,e.length,.19,.15,.04);
  wall(e,0x80745b,e.length/2,.13,e.length,.24,.13,.06);
 }
 // The longest northwest-facing segment is the pane-bearing facade, rather
 // than the almost-collinear short return at the north end.
 const front=edges.filter(e=>e.length>5&&e.nx<-.5&&e.nz<-.5).sort((a,b)=>b.length-a.length)[0];
 if(!front)return true;
 const u=front.length*.48,w=front.length*.79,base=.66,head=2.68;
 const glass=0x425864,frame=0xe5d9b5;
 wall(front,frame,u,(base+head)/2,w+.15,head-base+.19,.08,.085);
 wall(front,glass,u,(base+head)/2,w,head-base,.06,.16);
 for(let i=1;i<6;i++)wall(front,frame,u+w*(i/6-.5),(base+head)/2,.055,head-base,.08,.20);
 wall(front,frame,u,base-.055,w+.22,.095,.28,.12);
 // Roof canopy follows the host's alignment and is entirely above its own
 // roof; it does not add another kiosk or move the ground-level cafe terrace.
 const roofW=front.length*.78,roofDepth=3.5,roofOffset=-4.1,canopyY=height+2.27,roofMetal=0x8d7249;
 wall(front,0xb99b69,u,canopyY,roofW,.14,roofDepth,roofOffset);
 wall(front,roofMetal,u,canopyY-.10,roofW,.16,.11,roofOffset+roofDepth/2);
 for(const n of [-1,1])for(const d of [-1,1])
  wall(front,roofMetal,u+n*(roofW/2-.18),height+1.10,.095,2.20,.21,roofOffset+d*(roofDepth/2-.14));
 return true;
}
