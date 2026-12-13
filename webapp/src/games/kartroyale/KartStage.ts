import * as T from 'three';
import { contactMap } from './KartGround';

/** The garage itself is a wide viewport embedded in the portrait lobby.
 * Frame the seated driver against that viewport, including the taller karts. */
export function placeGarageCamera(camera:T.PerspectiveCamera, target:T.Vector3){
  const fit=Math.max(1,1.28/camera.aspect);
  camera.fov=36.5;
  camera.near=.08;
  camera.position.set(1.99*fit,.61+.97*fit,2.86*fit);
  camera.lookAt(target.set(0,.61,0));
}

export function createKartStage(){
  const group=new T.Group();
  group.name='Tirana showroom';
  const floor=new T.Mesh(new T.PlaneGeometry(120,120),new T.MeshStandardMaterial({
    color:0x101820,metalness:.22,roughness:.48
  }));
  floor.rotation.x=-Math.PI/2;
  floor.position.y=-.145;
  floor.receiveShadow=true;
  group.add(floor);

  const pad=new T.Mesh(new T.CylinderGeometry(1.57,1.64,.137,96),
    new T.MeshStandardMaterial({color:0x283338,roughness:.42,metalness:.53}));
  pad.position.y=-.073;
  pad.receiveShadow=true;
  group.add(pad);
  const trim=new T.MeshBasicMaterial({color:0xbaff29,toneMapped:false});
  const edge=new T.Mesh(new T.CylinderGeometry(1.60,1.61,.023,96,1,true),trim);
  edge.position.y=-.057;
  group.add(edge);
  const rim=new T.Mesh(new T.RingGeometry(1.505,1.519,96),trim);
  rim.rotation.x=-Math.PI/2;
  rim.position.y=-.003;
  group.add(rim);

  // Machined graduations on the metal turntable, batched into one draw.
  const ticks=new T.InstancedMesh(new T.BoxGeometry(.011,.003,1),
    new T.MeshStandardMaterial({color:0x88959c,roughness:.29,metalness:.71}),120);
  const m=new T.Object3D();
  for(let i=0;i<ticks.count;i++){
    const angle=i*Math.PI*2/ticks.count, length=i%10===0?.097:i%5===0?.065:.032;
    m.position.set(Math.sin(angle)*(1.48-length/2),-.002,Math.cos(angle)*(1.48-length/2));
    m.rotation.y=angle;
    m.scale.z=length;
    m.updateMatrix();
    ticks.setMatrixAt(i,m.matrix);
  }
  group.add(ticks);

  const contact=new T.Mesh(new T.PlaneGeometry(2.3,2.66),new T.MeshBasicMaterial({
    color:0x01060a,map:contactMap(),opacity:.88,transparent:true,depthWrite:false
  }));
  contact.rotation.x=-Math.PI/2;
  group.add(contact);
  const key=new T.PointLight(0xbce3ff,24,8,2);
  key.position.set(-2.4,2.1,-1.75);
  const rimLight=new T.PointLight(0x98c9ff,15,7,2);
  rimLight.position.set(2.4,2,.25);
  group.add(key,rimLight);
  return {group,trim};
}
