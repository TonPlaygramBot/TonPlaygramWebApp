import * as T from 'three';
import {ROAD_SURFACE_Y} from './roadFeel.mjs';
import type {Track} from './simulation.mjs';
import {surfaceHeight} from './racingSurface.mjs';
import type {SectorPractice} from './sectorPractice.mjs';

// One static geometry for the recorded line. Follow the track elevation, not
// a ghost's jump height. Amber indicates a speed drop over the next 15 m.
export function createSectorGuide(track:Track,{line,finish}:SectorPractice) {
  const root=new T.Group();
  root.name='Sector practice · recorded line';
  const vertices:number[]=[],colours:number[]=[];
  const cyan=new T.Color('#73f1ff'),amber=new T.Color('#ffbb38');
  let previous=-10,ahead=1;
  for(let i=1;i<line.length-1;i++){
    const p=line[i],before=line[i-1];
    if(p.at-previous<6)continue;
    previous=p.at;
    ahead=Math.max(ahead,i+1);
    while(ahead<line.length-1&&line[ahead].at-p.at<15)ahead++;
    const next=line[ahead];
    const speed=(p.at-before.at)/(p.time-before.time);
    const slowing=speed-(next.at-p.at)/(next.time-p.time)>3;
    const col=slowing?amber:cyan;
    const yaw=Math.atan2(line[i+1].x-before.x,line[i+1].z-before.z);
    const sin=Math.sin(yaw),cos=Math.cos(yaw);
    for(const [u,v] of [[-.63,-.8],[0,.75],[0,-.06],[0,-.06],[0,.75],[.63,-.8]]){
      const x=p.x+u*cos+v*sin,z=p.z-u*sin+v*cos;
      vertices.push(x,surfaceHeight(track,x,z)+ROAD_SURFACE_Y+.045,z);
      colours.push(col.r,col.g,col.b);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false});
  root.add(new T.Mesh(geo,mat));
  const arch=new T.Group(),width=finish.width??track.width;
  arch.position.set(finish.x,surfaceHeight(track,finish.x,finish.z),finish.z);
  arch.rotation.y=finish.yaw;
  const cube=new T.BoxGeometry();
  const beam=new T.MeshBasicMaterial({color:cyan,toneMapped:false});
  for(const sign of [-1,1,0]){
    const part=new T.Mesh(cube,beam);
    part.scale.set(sign ? .18:width+.18,sign?5:.3,.18);
    part.position.set(sign*width/2,sign?2.5:5,0);
    arch.add(part);
  }
  root.add(arch);
  return root;
}
