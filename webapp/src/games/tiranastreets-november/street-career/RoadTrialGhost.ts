import * as T from 'three';
import {groundHeight} from '../../tirana-east/terrainCore.mjs';
import {alignVehicle} from '../../tirana-east/terrainTransforms';
import type {Point} from '../shared/engine.mjs';
import type {GhostPose} from './trialGhost.mjs';

// A common translucent pace car for any recorded vehicle. It faces -Z like
// the physics heading. Only its pose comes from the run, never a live actor.
function silhouette(){
  // Longitudinal position, half width, belt height, roof height, roof half width.
  const sections=[
    [-2.13,.71,.49,.60,.63],[-1.9,.90,.59,.72,.78],[-1.30,.93,.72,.81,.79],
    [-.89,.91,.78,.86,.80],[-.24,.88,.82,1.37,.64],[.24,.89,.84,1.41,.63],
    [.80,.92,.86,1.35,.62],[1.53,.94,.83,.97,.73],[1.98,.88,.77,.91,.76],
    [2.12,.80,.73,.85,.72]
  ].map(([z,w,b,h,r])=>[
    [-w*.92,.22,z],[-w,b,z],[-r,h,z],[r,h,z],[w,b,z],[w*.92,.22,z]
  ]);
  const panels:number[]=[],edges:number[]=[],colors:number[]=[];
  // Vertex alpha lets the glass, wheel rims and light strips share one draw.
  const paint=[.032,.34,1,.36],glass=[.005,.048,.15,.36],tire=[0,.03,.09,.52];
  const trim=[.11,.68,1,.68],lights=[.58,.93,1,.85];
  const face=(color:number[],a:number[],b:number[],c:number[],d?:number[])=>{
    panels.push(...a,...b,...c);
    colors.push(...color,...color,...color);
    if(d){
      panels.push(...a,...c,...d);
      colors.push(...color,...color,...color);
    }
  };
  for(const [i,section] of sections.entries()){
    if(i===0||i===sections.length-1){
      for(let k=1;k<5;k++)face(paint,section[0],section[i?k+1:k],section[i?k:k+1]);
      for(let k=0;k<5;k++)edges.push(...section[k],...section[k+1]);
    }
    if(!i)continue;
    const prev=sections[i-1];
    for(let k=0;k<6;k++){
      const j=(k+1)%6;
      const glazing=i>=4&&i<=7&&(k===1||k===3||k===2&&(i===4||i===7));
      face(glazing?glass:paint,prev[k],section[k],section[j],prev[j]);
      edges.push(...prev[k],...section[k]);
    }
    if([3,4,6,7].includes(i))edges.push(...section[2],...section[3]);
  }
  for(const side of [-1,1]){
    // Wind mirrored panels outwards so the far wheels and door pillars
    // don't shine through the roof when the ghost rounds a bend.
    const sidePanel=(color:number[],a:number[],b:number[],c:number[],d:number[])=>{
      if(side<0)face(color,d,c,b,a);
      else face(color,a,b,c,d);
    };
    const pillar=sections[5],belt=pillar[side<0?1:4],roof=pillar[side<0?2:3];
    const offset=(v:number[])=>[v[0],v[1],v[2]+.07];
    sidePanel(trim,belt,roof,offset(roof),offset(belt));
    sidePanel(trim,[side*.87,.23,-.95],[side*.87,.29,-.95],[side*.87,.29,.95],[side*.87,.23,.95]);
    for(const z of [-1.33,1.34]){
      for(let i=0;i<20;i++){
        const point=(angle:number,r:number)=>[side*.936,.335+r*Math.cos(angle),z+r*Math.sin(angle)];
        const a=side*i*Math.PI/10,b=side*(i+1)*Math.PI/10;
        face(tire,point(a,0),point(a,.33),point(b,.33));
        face(trim,point(a,.318),point(a,.33),point(b,.33),point(b,.318));
        face(trim,point(a,.19),point(a,.22),point(b,.22),point(b,.19));
        if(i%4===0)face(trim,point(a,0),point(a,.19),point(b,.19));
      }
    }
    for(const z of [-2.14,2.13]){
      const y=z>0?.66:.44,out=z>0?side:-side;
      sidePanel(lights,[out*.12,y,z],[out*.71,y,z],[out*.71,y+.07,z],[out*.24,y+.07,z]);
      sidePanel(trim,[out*.42,y-.08,z],[out*.71,y-.08,z],[out*.71,y-.04,z],[out*.47,y-.04,z]);
    }
  }
  const geometry=(points:number[])=>new T.BufferGeometry()
    .setAttribute('position',new T.Float32BufferAttribute(points,3));
  return {panels:geometry(panels).setAttribute('color',new T.Float32BufferAttribute(colors,4)),edges:geometry(edges)};
}

export class RoadTrialGhost {
  readonly group=new T.Group();
  private readonly geometry=silhouette();
  private readonly body=new T.MeshBasicMaterial({
    vertexColors:true,transparent:true,depthWrite:false,toneMapped:false
  });
  private readonly outline=new T.LineBasicMaterial({
    color:0x9be5ff,transparent:true,depthWrite:false,toneMapped:false
  });
  constructor(){
    this.group.name='Rinia · session ghost';
    this.group.add(new T.Mesh(this.geometry.panels,this.body),new T.LineSegments(this.geometry.edges,this.outline));
    this.group.visible=false;
  }
  update(pose:GhostPose|null,player:Point|undefined,camera:T.Camera){
    this.group.visible=false;
    if(!pose||!player)return;
    const {x,z,heading}=pose;
    const gap=Math.hypot(player.x-x,player.z-z);
    const eye=Math.hypot(camera.position.x-x,camera.position.z-z);
    // Fade through overtakes in both cockpit and chase views. Keep depth
    // testing on so buildings and real traffic can occlude the ghost.
    const fade=Math.min(1,(gap-4)/5,(eye-3)/4,(110-eye)/30);
    if(fade<=0)return;
    this.body.opacity=fade;
    this.outline.opacity=.78*fade;
    this.group.position.set(x,groundHeight(x,z)+.035,z);
    this.group.rotation.set(0,heading,0);
    alignVehicle(this.group,heading);
    this.group.visible=true;
  }
  dispose(){
    this.group.removeFromParent();
    this.geometry.panels.dispose();
    this.geometry.edges.dispose();
    this.body.dispose();
    this.outline.dispose();
  }
}
