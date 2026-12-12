import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { loadCityAssetBytes } from '../cityAssetBytes.mjs';
import { COLLECTION_BY_ID } from '../shared/vehicleCollection.mjs';
import { collectRollingWheels, prepareModelWheels } from '../rollingWheels';
import { prepareVehicleMaterials } from '../vehicleMaterials';
import { disposeWeaponResources as disposeModels } from '../weaponModelResources';

// Karol Miklas (Punto GT) and everhard (A8), both CC BY 4.0. Full credits
// and original links in public/assets/tirana-streets/vehicle-collection/ATTRIBUTION.md.
const models = {
  hatch: { id:'fiat', paint:0x996627, height:1.72, shoulder:.81, belt:.83 },
  sedan: { id:'audi', paint:0x38384f, height:1.42, shoulder:.87, belt:.94 }
};
type Kind = keyof typeof models;
type Source = { users:number; abort:AbortController; loaded:Promise<T.Group | null> };
const sources = new Map<Kind,Source>();
const sides = [-1,1];

// At most one transfer and one decode per body style, even when several
// passengers arrive together. Only the last car owns the source's disposal.
async function load(kind:Kind, abort:AbortController) {
  const {id,height} = models[kind];
  const {url,name} = COLLECTION_BY_ID.get(id)!;
  const {signal} = abort;
  const timer = setTimeout(()=>abort.abort(),45000);
  const draco = new DRACOLoader().setWorkerLimit(1).setDecoderPath('/assets/tirana-streets/imported/draco/');
  let model:T.Group | undefined;
  try {
    const bytes = await loadCityAssetBytes(url,{signal});
    if (signal.aborted) return null;
    const loader = new GLTFLoader().setDRACOLoader(draco);
    model = (await loader.parseAsync(bytes,url.slice(0,url.lastIndexOf('/')+1))).scene;
    if (signal.aborted) return null;
    const box = new T.Box3().setFromObject(model);
    const size = box.getSize(new T.Vector3());
    if (!(size.x>0 && size.y>0 && size.z>0)) throw Error('Missing vehicle bounds');
    prepareModelWheels(model,id);
    prepareVehicleMaterials(model);
    const root = new T.Group();
    root.name = name;
    // Both Career originals face +X. Keep the authored wheel pivots in
    // their original coordinate frame and fit the local -Z street footprint.
    root.rotation.y = Math.PI/2;
    root.scale.set(4.5/size.x,height/size.y,1.9/size.z);
    const center = box.getCenter(new T.Vector3());
    model.position.sub(center.setY(box.min.y));
    root.add(model);
    model = undefined;
    return root;
  } catch (error) {
    if (!signal.aborted) console.warn('Civilian vehicle unavailable',name,error);
    return null;
  } finally {
    clearTimeout(timer);
    draco.dispose();
    if (model) disposeModels([model]);
  }
}

function acquire(kind:Kind) {
  let entry = sources.get(kind);
  if (!entry) {
    const abort = new AbortController();
    entry = {users:0,abort,loaded:load(kind,abort)};
    sources.set(kind,entry);
  }
  entry.users++;
  return entry;
}

function release(kind:Kind, entry:Source) {
  if (--entry.users) return;
  sources.delete(kind);
  entry.abort.abort();
  void entry.loaded.then(model=>{ if (model) disposeModels([model]); });
}

function fallback(kind:Kind) {
  const root = new T.Group();
  root.name = 'Street car · preview';
  const hatch = kind === 'hatch';
  const body = new T.MeshStandardMaterial({color:models[kind].paint,roughness:.36,metalness:.35});
  const window = new T.MeshStandardMaterial({color:0x25435a,roughness:.21,metalness:.54});
  const trim = new T.MeshStandardMaterial({color:0xbac1c6,roughness:.4,metalness:.64});
  const rubber = new T.MeshStandardMaterial({color:0x15151a,roughness:.91});
  const chassis = new T.Mesh(new RoundedBoxGeometry(1.9,.64,4.5,2,.14),body);
  chassis.position.y = .56;
  const cabin = new RoundedBoxGeometry(1.73,.75,hatch ? 2.98 : 2.74,2,.11);
  const p = cabin.attributes.position;
  for (let i=0;i<p.count;i++) {
    const lift = (p.getY(i)+.375)/.75;
    const rake = p.getZ(i)<0 ? .67 : hatch ? -.12 : -.59;
    p.setXYZ(i,p.getX(i)*(1-lift*.17),p.getY(i),p.getZ(i)+lift*rake);
  }
  cabin.computeVertexNormals();
  const glass = new T.Mesh(cabin,window);
  glass.position.set(0,1.12,hatch ? .57 : .18);
  const roof = new T.Mesh(new RoundedBoxGeometry(1.46,.1,hatch ? 2.19 : 1.52,1,.04),body);
  roof.position.set(0,1.49,hatch ? .85 : .22);
  root.add(chassis,glass,roof);
  const tire = new T.CylinderGeometry(.326,.326,.22,20).rotateZ(Math.PI/2);
  const spoke = new T.BoxGeometry(.23,.057,.41);
  const light = new T.BoxGeometry(.39,.105,.032);
  const white = new T.MeshBasicMaterial({color:0xffefd5});
  for (const side of sides) {
    const lamp = new T.Mesh(light,white);
    lamp.position.set(.61*side,.67,-2.24);
    root.add(lamp);
    for (const axle of sides) {
      const wheel = new T.Mesh(tire,rubber);
      wheel.position.set(.839*side,.326,1.38*axle);
      wheel.userData.rollingWheel = {axis:[-1,0,0],radius:.326};
      for (let i=0;i<3;i++) {
        const rim = new T.Mesh(spoke,trim);
        rim.rotation.x = i*Math.PI/3;
        wheel.add(rim);
      }
      root.add(wheel);
    }
  }
  return root;
}

// The two GLBs combine their doors with the bodywork. At the exit only,
// shade the openings and swing separate framed panels around the front posts.
function frontDoors(kind:Kind) {
  const {paint,shoulder,belt} = models[kind];
  const group = new T.Group();
  const outline = new T.Shape();
  const top = kind==='hatch' ? 1.36 : 1.29;
  outline.moveTo(0,.32);
  outline.lineTo(0,belt);
  outline.quadraticCurveTo(.32,top,.69,top);
  outline.lineTo(1.12,top);
  outline.lineTo(1.12,.38);
  outline.quadraticCurveTo(1.12,.29,1,.29);
  outline.closePath();
  const portal = new T.ShapeGeometry(outline).rotateY(-Math.PI/2);
  const dark = new T.MeshBasicMaterial({color:0x121923,side:T.DoubleSide});
  const frame = new T.ExtrudeGeometry(outline,{depth:.038,bevelEnabled:false})
    .translate(0,0,-.019).rotateY(-Math.PI/2);
  const enamel = new T.MeshStandardMaterial({color:paint,metalness:.28,roughness:.4});
  const window = new T.Shape();
  window.moveTo(.08,belt);
  window.quadraticCurveTo(.37,top-.047,.69,top-.047);
  window.lineTo(1.07,top-.047);
  window.lineTo(1.07,belt);
  window.closePath();
  const glass = new T.ExtrudeGeometry(window,{depth:.045,bevelEnabled:false})
    .translate(0,0,-.0225).rotateY(-Math.PI/2);
  // Follow the inward slope of the cabin instead of extending the doorway
  // vertically past the upper window trim. Mirror in local X on the left.
  for (const geometry of [portal,frame,glass]) {
    const p = geometry.attributes.position;
    for (let i=0;i<p.count;i++) {
      const t = T.MathUtils.clamp((p.getY(i)-belt)/(top-belt),0,1);
      p.setX(i,p.getX(i)-.21*t);
    }
    geometry.computeVertexNormals();
  }
  const tint = new T.MeshStandardMaterial({color:0x253f55,metalness:.67,roughness:.14});
  const handle = new RoundedBoxGeometry(.069,.04,.18,1,.018);
  const chrome = new T.MeshStandardMaterial({color:0xc4c9d2,metalness:.7,roughness:.27});
  const hinges = sides.map(side=>{
    const doorway = new T.Mesh(portal,dark);
    doorway.position.set(side*shoulder,0,-.97);
    doorway.scale.x = side;
    const door = new T.Group();
    door.name = 'Front door ' + (side<0 ? 'left' : 'right');
    door.position.set(side*(shoulder+.035),0,-.97);
    door.scale.x = side;
    const grip = new T.Mesh(handle,chrome);
    grip.position.set(0,belt-.105,.92);
    door.add(new T.Mesh(frame,enamel),new T.Mesh(glass,tint),grip);
    group.add(doorway,door);
    return door;
  });
  group.visible = false;
  return {group,hinges};
}

export function createCivilianCar(kind:Kind) {
  const group = new T.Group();
  group.name = 'Revolucion · ' + kind;
  const preview = fallback(kind);
  const doors = frontDoors(kind);
  const lamps = new T.MeshBasicMaterial({color:0x8a0a14,toneMapped:false});
  const lens = new RoundedBoxGeometry(.24,.077,.038,1,.018);
  const rear = new T.Group();
  rear.name = 'Brake lights';
  rear.position.z = 2.244;
  for (const side of sides) {
    const lamp = new T.Mesh(lens,lamps);
    lamp.position.set(.55*side,.76,0);
    rear.add(lamp);
  }
  group.add(preview,doors.group,rear);
  let source:Source | undefined, ready:Promise<void> | undefined;
  let model:T.Group | undefined, wheels = collectRollingWheels(preview);
  let dead = false, travel = 0;
  function turn() {
    for (const wheel of wheels) {
      const radians = travel / (wheel.radius * (model?.scale.y ?? 1));
      wheel.pivot.quaternion.setFromAxisAngle(wheel.axis,radians).multiply(wheel.rest);
    }
  }
  function attach(template:T.Group | null) {
    if (dead || !template) return;
    model = template.clone();
    wheels = collectRollingWheels(model);
    turn();
    // Both rear panels recede towards the edges at the height of the lenses.
    rear.position.z = kind==='hatch' ? 2.069 : 2.116;
    for (const lamp of rear.children) {
      lamp.rotation.y = Math.sign(lamp.position.x)*(kind==='hatch' ? .39 : .49);
    }
    group.add(model);
    preview.removeFromParent();
    disposeModels([preview]);
    preview.clear();
  }
  return {
    group,
    whenIdle:()=>ready ?? Promise.resolve(),
    update(distance:number, brake:boolean, door:number, _colour:number, calm:boolean) {
      if (dead) return;
      if (!source && group.visible) {
        source = acquire(kind);
        ready = source.loaded.then(attach);
      }
      travel = calm ? 0 : distance;
      turn();
      lamps.color.setHex(brake ? 0xff3429 : 0x8a0a14);
      doors.group.visible = door>0;
      const open = T.MathUtils.clamp(door,0,1);
      doors.hinges[0].rotation.y = -open;
      doors.hinges[1].rotation.y = open;
    },
    dispose() {
      if (dead) return;
      dead = true;
      group.removeFromParent();
      model?.removeFromParent();
      disposeModels([group]);
      group.clear();
      if (source) release(kind,source);
      source = undefined;
      wheels = [];
      model = undefined;
    }
  };
}
