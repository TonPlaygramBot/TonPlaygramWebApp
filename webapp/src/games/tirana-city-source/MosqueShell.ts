import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Original procedural exterior masses, fitted to the existing placement. */
export function mosqueShell(cartoon=false) {
  const stone:T.BufferGeometry[]=[],lead:T.BufferGeometry[]=[],trim:T.BufferGeometry[]=[];
  const box=(x:number,y:number,z:number,w:number,h:number,d:number)=>stone.push(new T.BoxGeometry(w,h,d).translate(x,y,z));
  const dome=(x:number,y:number,z:number,r:number,h:number)=>lead.push(new T.SphereGeometry(r,16,8,0,Math.PI*2,0,Math.PI/2).scale(1,h/r,1).translate(x,y,z));
  box(0,.35,0,60,.7,78);box(0,7.4,14,55,13.4,46);box(0,17,14,41,6,36);
  box(-23,5.2,-23,9,9.8,28);box(23,5.2,-23,9,9.8,28);box(0,5.2,-33,38,9.8,8);
  box(0,.8,-22,38,.15,21);
  stone.push(new T.CylinderGeometry(13.3,13.3,4.2,24).translate(0,22.1,14));
  dome(0,24.2,14,13.5,9.3);
  for(const [x,z] of [[-15,14],[15,14],[0,29],[0,-1]])dome(x,18.7,z,9.1,6.4);
  for(const x of [-18,18])for(const z of [29,-1])dome(x,15.8,z,5.2,3.8);
  for(const x of [-15,-7.5,0,7.5,15])dome(x,10.2,-32,3.7,2.5);
  for(const x of [-23,23])for(const z of [-15,-23])dome(x,10.2,z,3.7,2.5);
  for(const x of [-26,26])for(const z of [34,-7]){
    stone.push(new T.CylinderGeometry(1.38,2.35,10.35,8).translate(x,5.825,z));
    stone.push(new T.CylinderGeometry(.82,1.38,33.5,12).translate(x,26.75,z));
    for(const y of [22,31,39.5])stone.push(new T.CylinderGeometry(2.04,1.5,1.2,12).translate(x,y,z));
    lead.push(new T.ConeGeometry(1.1,6.7,12).translate(x,46.65,z));
  }
  if(cartoon){
    // Recessed arcade silhouettes and gilded drum band, no external image decals.
    const arcade=(x:number,z:number,yaw:number)=>{
      trim.push(new T.PlaneGeometry(2.55,4.2).rotateY(yaw).translate(x,2.8,z));
      trim.push(new T.CircleGeometry(1.275,12,0,Math.PI).rotateY(yaw).translate(x,4.9,z));
    };
    for(const x of [-16,-8,0,8,16])arcade(x,-37.02,Math.PI);
    for(const x of [-19,-9.5,0,9.5,19])arcade(x,37.02,0);
    for(const side of [-1,1])for(const z of [-19,-11,-3,5,14,23,31])
      arcade(side*27.52,z,side*Math.PI/2);
    lead.push(new T.TorusGeometry(13.31,.10,4,24).rotateX(Math.PI/2).translate(0,24.15,14));
  }
  const group=new T.Group();group.name=cartoon?'Namazgah procedural cartoon exterior':'Namazgah complete startup shell';
  for(const [parts,color] of [[stone,cartoon?0xffe2aa:0xe8e0ca],[lead,cartoon?0x517da7:0x52636d],[trim,0x58688d]] as const){
    if(!parts.length)continue;
    const geometry=mergeGeometries(parts,false);parts.forEach(g=>g.dispose());
    if(!geometry)throw Error('Cannot build Namazgah startup shell');
    const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({color,roughness:.8}));mesh.receiveShadow=true;group.add(mesh);
  }
  return group;
}
