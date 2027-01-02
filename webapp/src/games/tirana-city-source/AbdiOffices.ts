import * as T from 'three';
import {upperWindowCentres} from './centralStoreys.mjs';

// Reviewed against the project's central OSM extract. A wall run can span
// two edges where the door itself is an OSM vertex. Keep all upper glass
// owned by cityBaseRenderer. Stone, metal and joinery are interpretations,
// not a reconstruction of any tenant or a change to building access.
type Run={corners:number;from:number;points:number[][];height:number;stone:number;door?:string};
const runs:Record<string,Run>={
  '404972898':{corners:13,from:3,points:[[72.82,42.96],[84.1,41.73]],height:12.8,stone:0xd3bf9e},
  '469424837':{corners:10,from:5,points:[[134.92,21.42],[136.77,21.2],[173.06,16.93]],height:12.8,stone:0xe1d1b6,door:'11173184079'},
  '469424838':{corners:11,from:3,points:[[172.78,14.57],[175.48,14.24],[178.08,13.93]],height:12.8,stone:0xd5d3c8,door:'11173184082'},
  '404972895':{corners:12,from:0,points:[[210.44,10.11],[187.44,13.95]],height:12.8,stone:0xc7b5a5},
  '459085874':{corners:4,from:0,points:[[224.96,23.2],[253.11,19.58]],height:6.4,stone:0xe6d3af},
};

export function officeFront(b:{id:string;p:number[][];h:number}|undefined) {
  if(!b)return;
  const r=runs[b.id];
  if(!r||b.h!==r.height||b.p.length!==r.corners||!r.points.every(([x,z],i)=>{
    const v=b.p[r.from+i];return Math.hypot(v[0]-x,v[1]-z)<.014;
  }))return;
  const root=new T.Group(),[ox,oz]=r.points[0];
  root.position.set(ox,0,oz);
  root.name='Abdi Toptani · '+b.id;
  const metal=0x323f48,stone=r.stone,coating=0x837768;
  const poses:T.Matrix4[]=[],colors:number[]=[];
  const pose=new T.Object3D();
  const levels=upperWindowCentres(b,4,b.h-1,3.3);
  const bank=b.id==='404972898'||b.id==='459085874'?1:-1;
  function wall([ax,az]:number[],[bx,bz]:number[],entry=false){
    const length=Math.hypot(bx-ax,bz-az);
    const sign=bx>ax?1:-1;
    const nx=sign*(bz-az)/length,nz=-sign*(bx-ax)/length;
    // Face the street regardless of the ring winding.
    const outX=bank*nx,outZ=bank*nz;
    const x=entry?r.points[1][0]:(ax+bx)*.5,z=entry?r.points[1][1]:(az+bz)*.5;
    pose.rotation.y=Math.atan2(outX,outZ);
    function part(u:number,y:number,d:number,w:number,h:number,t:number,c:number){
      pose.position.set(x-ox+outX*d+outZ*u,y,z-oz+outZ*d-outX*u);
      pose.scale.set(w,h,t);pose.updateMatrix();
      poses.push(pose.matrix.clone());colors.push(c);
    }
    if(entry){
      // Frames stop at the existing shell. The handles flank the meeting
      // stile and stay within the projecting stone jambs.
      for(const side of [-1,1]){
        part(side*1.214,1.514,.108,.258,3.018,.229,stone);
        part(side*1.214,.278,.127,.304,.512,.264,coating);
        part(side*1.034,1.466,.101,.098,2.913,.134,metal);
        part(side*.513,1.506,.068,.969,2.81,.048,0x26404b);
        part(side*.512,.239,.127,.987,.257,.073,metal);
        part(side*.109,1.279,.186,.039,.51,.059,0xc7ad79);
        for(const h of [1.042,1.516])part(side*.109,h,.139,.038,.032,.085,0x988464);
      }
      part(0,1.459,.108,.063,2.903,.079,metal);
      part(0,2.373,.123,2.028,.077,.097,metal);
      part(0,.069,.192,2.146,.129,.39,coating);
      part(0,2.968,.168,2.716,.18,.348,stone);
      part(0,3.076,.276,2.864,.072,.559,metal);
      return;
    }
    if(length<6)return;
    const width=length-2,divisions=Math.ceil(width/1.68);
    for(const y of levels){
      part(0,y-.691,.123,width+.28,.118,.264,stone);
      part(0,y+.676,.079,width+.26,.093,.172,coating);
      for(let i=0;i<=divisions;i++){
        const pier=i===0||i===divisions||i%3===0;
        part(width*(i/divisions-.5),y,.115,pier?.136:.047,1.26,pier?.168:.078,pier?stone:metal);
      }
    }
    part(0,r.height-.182,.102,length-.12,.24,.221,stone);
    part(0,r.height-.345,.058,length-.12,.065,.133,coating);
  }
  for(let i=1;i<r.points.length;i++)wall(r.points[i-1],r.points[i]);
  if(r.door){
    root.userData.entranceNode=r.door;
    wall(r.points[0],r.points[2],true);
  }
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.64}),poses.length);
  const tint=new T.Color();
  for(let i=0;i<poses.length;i++){mesh.setMatrixAt(i,poses[i]);mesh.setColorAt(i,tint.setHex(colors[i]));}
  mesh.receiveShadow=true;root.add(mesh);
  return root;
}
