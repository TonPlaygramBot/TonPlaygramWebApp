import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {Batch, buildCoachwork} from './revolucion/streetCoachwork';
import {prepareVehicleMaterials} from './vehicleMaterials';
import type {CivilianAppearance} from './CivilianVehicleAppearance';

// The existing van generator bakes a painted sky into opaque window bands.
// Separate those bands from the trim once per template so the actual driver,
// light and reflections remain visible through the panes in Career.
const paneColours = new Set([0x080b10,0x10161b,0x1c252c,0x121921,0x1c242c,0x10171c]);
function separateSurfaces(geometry:T.BufferGeometry, panelRear:boolean) {
  const index=geometry.index!, colours=geometry.getAttribute('color');
  const positions=geometry.getAttribute('position');
  const color=new T.Color();
  const trim:number[]=[], paint:number[]=[], glass:number[]=[];
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i);
    const hex=color.fromBufferAttribute(colours,a).getHex();
    let layer=hex===0x92989e ? paint : trim;
    if(paneColours.has(hex)) layer=panelRear && positions.getZ(a)>0 ? paint : glass;
    layer.push(a,index.getX(i+1),index.getX(i+2));
  }
  geometry.setIndex(trim.concat(paint));
  geometry.clearGroups();
  geometry.addGroup(0,trim.length,0);
  geometry.addGroup(trim.length,paint.length,1);
  const panes=new T.BufferGeometry();
  panes.setAttribute('position',positions);
  panes.setAttribute('normal',geometry.getAttribute('normal'));
  panes.setIndex(glass);
  return panes;
}

function fittings(cargo:boolean){
  const b=new Batch();
  if(cargo){
    // Raised panel roof with shallow rain channels and a ribbed load partition.
    b.box(0x92989e,0,2.038,.54,1.638,.36,3.54,.156);
    for(const x of [-.57,-.285,0,.285,.57]) b.box(0xa7afb4,x,2.218,.54,.038,.017,3.16,.008);
    b.box(0x51595d,0,1.11,.02,1.66,1.52,.05,.02);
    for(const s of [-1,1]){
      b.box(0x313942,s*.688,2.208,.56,.041,.135,3.04,.014);
      for(const z of [.29,1.96]) b.box(0x303942,0,2.258,z,1.59,.044,.071,.015);
    }
  }else{
    for(const z of [.73,1.63]){
      b.box(0x34383c,0,.684,z,1.54,.13,.46,.055);
      b.box(0x25292c,0,.957,z+.22,1.54,.54,.14,.056);
      for(const x of [-.485,0,.485])b.box(0x353a3f,x,1.295,z+.22,.31,.17,.13,.055);
    }
  }
  return b.build();
}

/** One reusable template per style. The street shell faces -Z. Expose the
 * same native +X interior / plate frame as the ordinary GLB fleet, then
 * apply the shared road wrapper turn. Neither transform scales the body. */
export function buildCareerVan(cargo:boolean) {
  const shape=buildCoachwork('van');
  const root=new T.Group(), native=new T.Group(), body=new T.Group();
  root.name=cargo?'High-roof cargo van':'Passenger van';
  native.rotation.y=body.rotation.y=-Math.PI/2;
  root.add(native);native.add(body);
  const trim=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.49,metalness:.19});
  const paint=new T.MeshStandardMaterial({side:T.DoubleSide,color:0xdce1e4,roughness:.29,metalness:.39});
  paint.name='Van paint';
  const glass=new T.MeshStandardMaterial({side:T.DoubleSide,color:0x597182,transparent:true,
    opacity:.42,roughness:.14,metalness:.26,depthWrite:false});
  glass.name='Van glass';glass.forceSinglePass=true;
  const panels=(geometry:T.BufferGeometry,rear=false)=>{
    const panes=separateSurfaces(geometry,rear);
    const shell=new T.Mesh(geometry,[trim,paint]);
    shell.add(new T.Mesh(panes,glass));
    return shell;
  };
  const detail=fittings(cargo);
  const shell=mergeGeometries([shape.body,detail]);
  shape.body.dispose();detail.dispose();
  body.add(panels(shell,cargo));
  shape.doors.forEach((geometry,i)=>{
    const door=panels(geometry);
    door.name=i?'BodyDoorRColor1':'BodyDoorLColor1';
    door.position.set(i?.905:-.905,0,shape.pivot);
    body.add(door);
  });
  const lamp=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false});
  const brake=new T.Mesh(shape.brake,lamp.clone());
  brake.name='Van brake lights';brake.material.color.setHex(0x92121a);
  body.add(new T.Mesh(shape.head,lamp),brake);
  for(const x of [-.822,.822])for(const z of [shape.front,shape.rear]){
    const axle=new T.Group(),wheel=new T.Mesh(shape.wheel,trim);
    axle.position.set(x,shape.r,z);
    wheel.rotation.y=x<0 ? Math.PI : 0;
    wheel.userData.rollingWheel={axis:[-1,0,0],radius:shape.r,front:z===shape.front};
    axle.add(wheel);body.add(axle);
  }
  prepareVehicleMaterials(root);
  return root;
}

export type VanAppearance = CivilianAppearance & { brake?:(active:boolean)=>void };
export function withVanBrakes(group:T.Group,appearance:CivilianAppearance):VanAppearance {
  const lamp=group.getObjectByName('Van brake lights') as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>;
  const local=lamp.material=lamp.material.clone();
  let lit=false;
  return {
    showPlates:appearance.showPlates,
    brake(active){
      if(lit===active)return;
      lit=active;
      local.color.setHex(lit?0xff3426:0x92121a);
    },
    dispose(){local.dispose();appearance.dispose();}
  };
}
