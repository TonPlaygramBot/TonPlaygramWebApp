import * as T from 'three';
import { LANDMARK_DATA } from './landmarkData.mjs';

const WATER_LEVEL = .22;
const COPING_HEIGHT = .36;

/** Mapped Taivani basin and jet locations. The hollow stone coping and water
 * depths are original render geometry, not measurements; no road/track or
 * walking collider is added. */
export class RiniaFountain {
 readonly group=new T.Group();
 private readonly water:T.Points;
 private lastPose=Number.NaN;
 private disposed=false;
 constructor(){
  const source=LANDMARK_DATA.fountain;
  this.group.name='Parku Rinia · Taivani mapped fountain';
  this.group.userData={osm:source.id,jetSources:source.jets.map(j=>j.id)};
  const cx=source.p.reduce((a,p)=>a+p[0],0)/source.p.length;
  const cz=source.p.reduce((a,p)=>a+p[1],0)/source.p.length;
  const outline=source.p.map(p=>new T.Vector2(p[0],-p[1]));
  // The existing outline is the exterior rim, not the water surface. Inset
  // the inner face 2.2% toward the pond centre, keeping all 43 mapped perimeter points.
  const inner=source.p.map(p=>new T.Vector2(cx+(p[0]-cx)*.978,-(cz+(p[1]-cz)*.978)));
  const rimShape=new T.Shape(outline);
  rimShape.holes.push(new T.Path([...inner].reverse()));
  const basin=new T.Mesh(new T.ExtrudeGeometry(rimShape,{depth:COPING_HEIGHT,bevelEnabled:false}).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0xa6a299,roughness:.89}));
  basin.name='Parku Rinia fountain basin';basin.receiveShadow=true;this.group.add(basin);
  const poolGeometry=new T.ShapeGeometry(new T.Shape(inner)).rotateX(-Math.PI/2);
  const positions=poolGeometry.getAttribute('position');
  const colors=new Float32Array(positions.count*3);
  const shallow=new T.Color(0x6d928b),dark=new T.Color(0x376364),color=new T.Color();
  for(let i=0;i<positions.count;i++){
   const x=positions.getX(i),z=positions.getZ(i);
   // Broad colour variation picks out the stone edge without a noisy
   // repeating texture or another render pass.
   const brightness=.55+.3*Math.sin(x*.13+z*.17);
   color.copy(dark).lerp(shallow,brightness).toArray(colors,i*3);
  }
  poolGeometry.setAttribute('color',new T.BufferAttribute(colors,3));
  const pool=new T.Mesh(poolGeometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.29,metalness:.13}));
  pool.position.y=WATER_LEVEL;pool.name='Parku Rinia fountain water';this.group.add(pool);
  this.water=new T.Points(new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(new Float32Array(source.jets.length*48*3),3).setUsage(T.DynamicDrawUsage)),new T.PointsMaterial({color:0xd5edf2,size:.19,transparent:true,opacity:.74,depthWrite:false}));
  this.water.name='Parku Rinia animated fountain jets';this.water.frustumCulled=false;this.group.add(this.water);
  this.update(0);
 }
 update(seconds:number,viewer?:{x:number;z:number},battery=false){
  if(this.disposed)return;
  const jets=LANDMARK_DATA.fountain.jets,centre=jets[0].p;
  this.group.visible=!viewer||Math.hypot(viewer.x-centre[0],viewer.z-centre[1])<(battery?180:450);
  if(!this.group.visible)return;
  // Freeze jets on Battery; the vertex buffer is written only on a pose change.
  const pose=battery?0:Number.isFinite(seconds)?seconds*.6:0;
  if(pose===this.lastPose)return;
  this.lastPose=pose;
  const p=this.water.geometry.getAttribute('position') as T.BufferAttribute;
  for(let j=0;j<jets.length;j++)for(let i=0;i<48;i++){
   const a=(i%8)*Math.PI/4,t=((pose+Math.floor(i/8)/6)%1+1)%1;
   p.setXYZ(j*48+i,jets[j].p[0]+Math.cos(a)*t*2,WATER_LEVEL+Math.sin(t*Math.PI)*(j===0?5.4:3.4),jets[j].p[1]+Math.sin(a)*t*2);
  }
  p.needsUpdate=true;
 }
 dispose(){
  if(this.disposed)return;this.disposed=true;
  this.group.removeFromParent();this.group.traverse(o=>{if(o instanceof T.Mesh||o instanceof T.Points){o.geometry.dispose();(o.material as T.Material).dispose();}});this.group.clear();
 }
}
