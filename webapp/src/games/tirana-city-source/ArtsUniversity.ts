import type {BufferGeometry} from 'three';
import {Exterior,face,type Face} from './CentralArchitecture';
import type {ReferenceProfile} from './profiles.mjs';
import type {FacadeEdge} from './sourceCore.mjs';

const shutter=0x244333,glass=0x354349,plinth=0xada89e;

// The square-facing elevation of way 410277122 is split at the middle
// opening. Work outwards from that join, independent of ring direction.
export function artsUniversity(p:ReferenceProfile,edges:FacadeEdge[],height:number,
    add:(color:number,geometry:BufferGeometry)=>void){
  if(p.style!=='arts')return false;
  const wings=edges.filter(e=>e.nx>.95&&e.length>28);
  if(wings.length!==2)return false;
  const [north,south]=wings.sort((a,b)=>a.z-b.z);
  const join=[north.a,north.b].find(v=>[south.a,south.b].some(w=>w[0]===v[0]&&w[1]===v[1]));
  if(!join)return false;

  const o=new Exterior();
  const elevation=(e:Parameters<typeof face>[0]):Face=>{
    const f=face(e);
    return (u,y,d)=>f(u,y*height/9.6,d);
  };
  for(const e of edges){
    const f=elevation(e),w=e.length;
    o.ledge(f,p.trim,0,9.50,w,.20,.32);
    o.ledge(f,p.trim,0,9.21,w,.08,.25);
    if(wings.includes(e))continue;
    // Keep the existing three rows of simple bays on the other elevations.
    o.pane(f,p.trim,0,.42,w,.72,.11);
    if(w<3)continue;
    const count=Math.max(1,Math.round(w/4));
    for(let i=0;i<count;i++)for(const y of [1.25,4.5,7.65]){
      const u=w*((i+.5)/count-.5),h=y<2?1.25:2.3;
      o.pane(f,p.trim,u,y,1.65,h+.24,.13);
      o.pane(f,shutter,u,y,1.4,h,.18);
      o.pane(f,p.trim,u,y,.06,h,.20);
    }
  }

  // Ergys Veliu, 2017-12-03. Five openings below an uninterrupted
  // upper wall. Depths and proportions are visual estimates on the shell.
  const angle=(north.yaw+south.yaw)/2;
  const f=elevation({x:join[0],z:join[1],nx:Math.sin(angle),nz:Math.cos(angle)});
  const pitch=3.7,half=2.5*pitch,pier=.76;
  o.ledge(f,p.color,0,6.6,2*half,5.6,.18);
  o.pane(f,glass,0,2.2,2*half,3.2,.025);
  for(let i=0;i<=5;i++){
    o.ledge(f,p.trim,i*pitch-half,2.2,pier,3.2,.22,.025);
  }
  // Each tread extends under the next riser. Do not run the plinth
  // through the entrances or cut a doorway through the source building.
  for(let i=0;i<4;i++){
    o.ledge(f,i%2?p.trim:plinth,0,.075+.15*i,2*half+2.4-.4*i,.15,1.86-.38*i);
  }

  for(const wing of wings){
    const sign=wing===north?1:-1;
    const width=wing.length-half,mid=sign*(half+width/2);
    o.ledge(f,plinth,mid,.30,width,.6,.14);
    // Five aligned axes per flank, with short lower windows and taller
    // middle windows. The upper shutters leave a strip of glass exposed.
    for(let i=0;i<5;i++){
      const u=sign*(half+width*(i+1)/5.7);
      for(const [y,h] of [[1.56,1.08],[4.52,1.68],[7.7,1.32]]){
        const w=1.54,open=y>4?h*.22:0;
        o.pane(f,glass,u,y,w,h,.028);
        o.pane(f,shutter,u,y+open/2,w,h-open,.044);
        o.pane(f,glass,u,y+open/2,.042,h-open,.056);
        for(const side of [-1,1]){
          o.ledge(f,p.trim,u+side*(w/2+.056),y,.112,h,.151);
        }
        o.ledge(f,p.trim,u,y+h/2+.05,w+.224,.10,.151);
        o.ledge(f,p.trim,u,y-h/2-.048,w+.27,.096,.235);
      }
    }
  }
  o.finish(add);
  return true;
}
