import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildFutureKart } from '../../kartroyale/futureKartModel.mjs';
import { STEERING_WHEEL_ANGLE } from '../../kartroyale/driverPose.mjs';
import { KartDriver } from '../../kartroyale/KartDriver';
import { KART_LENGTH } from '../../kartroyale/racingDimensions.mjs';
import { loadCityAssetBytes } from '../cityAssetBytes.mjs';
import { disposeWeaponResources as releaseModels } from '../weaponModelResources';
import { createCivilianCar } from './civilianCars';
import { createStreetVehicle } from './streetVehicles';
import { districts, toLocal } from './cityWalk.mjs';
import type { KartSeat } from './turi';
import { createResponseKartView, createSupportKartView } from './supportKartView';
import type { createSupportKart, createSupportKarts } from './supportKart.mjs';

type Vehicle = { x:number; y:number; z:number; yaw:number };
type Patrol = Vehicle & {
  kind:'kart'|'sedan'|'hatch'|'van'; speed:number; distance:number; unit:string;
};
type Ride = {
  parked:Vehicle[]; near:number[]; active:number; steer:number; speed:number; distance:number; braking?:boolean; chasers:Patrol[];
};
type Frame = {
  session?:{field?:{kart?:ReturnType<typeof createSupportKart>; supportKarts?:ReturnType<typeof createSupportKarts>}|null}|null;
  tour?:{district:number; ride?:Ride|null; walking?:boolean}|null;
  elapsed:number; player:{x:number; z:number};
};
type Pilot = { drive(seat: KartSeat | null):void };

// Racing's sculpted Aero uses a +Z nose and the original steering and pedal
// sockets. Bake rigid pieces per joint once to retain the moving parts without
// drawing each wheel nut and upholstery material for every parked copy.
function racingTemplate() {
  const model = buildFutureKart('aero-04');
  const bounds = new T.Box3().setFromObject(model);
  const fit = KART_LENGTH / (bounds.max.z - bounds.min.z);
  model.scale.setScalar(fit);
  model.position.set(0, -bounds.min.y * fit, (bounds.max.z + bounds.min.z) * .5 * fit);
  model.rotation.y = Math.PI;
  // Connect the paired rear stays with a low crosspiece and a rear lamp.
  const rail = new T.Mesh(new T.BoxGeometry(.91,.07,.153), new T.MeshStandardMaterial({color:0x26282e}));
  rail.geometry.translate(0,.77,-1.03);
  model.getObjectByName('body')!.add(rail);
  const finish = new T.MeshStandardMaterial({vertexColors:true, metalness:.22, roughness:.54});
  const old = new Set<T.Material>();
  const joints:T.Group[] = [];
  model.traverse(o => { if (o instanceof T.Group) joints.push(o); });
  for (const joint of joints) {
    const parts:T.BufferGeometry[] = [];
    for (const mesh of [...joint.children]) {
      if (!(mesh instanceof T.Mesh) || mesh.name === 'Aero heritage green lacquer') continue;
      const geometry = mesh.geometry, colour = mesh.material.color;
      const rgb = new Float32Array(geometry.attributes.position.count * 3);
      for (let n=0; n<rgb.length; n+=3) colour.toArray(rgb,n);
      geometry.setAttribute('color', new T.BufferAttribute(rgb,3));
      parts.push(geometry);
      old.add(mesh.material);
      mesh.removeFromParent();
    }
    if (!parts.length) continue;
    const batch = new T.Mesh(mergeGeometries(parts),finish);
    batch.castShadow = batch.receiveShadow = true;
    joint.add(batch);
    for (const g of parts) g.dispose();
  }
  const lamp = new T.Mesh(new T.BoxGeometry(.72,.042,.012), new T.MeshBasicMaterial({toneMapped:false}));
  lamp.position.set(0,.77,-1.107);
  lamp.name = 'Brake strip';
  model.add(lamp);
  for (const m of old) m.dispose();
  return model;
}

function kart(template:T.Group, patrol:boolean) {
  const model = template.clone(), root = new T.Group();
  const body = model.getObjectByName('body')!;
  const trim = model.getObjectByName('Aero heritage green lacquer') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
  trim.material = trim.material.clone();
  const rear = model.getObjectByName('Brake strip') as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>;
  rear.material = rear.material.clone();
  const wheels = ['fl','fr','rl','rr'].map(s=>model.getObjectByName('wheel_'+s)!);
  const steer = ['fl','fr'].map(s=>model.getObjectByName('steer_'+s)!);
  const rim = model.getObjectByName('steering_wheel')!;
  const tyre = model.userData.wheelRadius * model.scale.y;
  const seat = { body, yaw:0, steer:0, speed:0, time:0 };
  root.name = patrol ? 'Tirana · patrol kart' : 'Tirana · street kart';
  root.add(model);
  function move(angle:number, speed:number, distance:number, time:number, accent:number, calm:boolean, brake=false) {
    for (const wheel of wheels) wheel.rotation.x = calm ? 0 : distance/tyre;
    for (const pivot of steer) pivot.rotation.y = -.5 * angle;
    rim.rotation.z = STEERING_WHEEL_ANGLE * angle;
    trim.material.color.setHex(accent);
    rear.material.color.setHex(brake ? 0xff3631 : speed ? 0xae0919 : 0x680c14);
    seat.yaw = root.rotation.y;
    seat.steer = angle;
    seat.speed = speed;
    seat.time = time;
  }
  return {root, body, seat, move};
}

// A steering-wheel silhouette identifies enterable karts without another
// text label, a downloaded icon or an extra per-frame canvas upload.
function steeringIcon() {
  const ring = new T.TorusGeometry(.16,.018,6,32);
  const spokes = [0,Math.PI,Math.PI/2].map(turn => new T.BoxGeometry(.16,.023,.012)
    .translate(-.08,0,0).rotateZ(turn));
  const hub = new T.CircleGeometry(.046,16);
  const parts = [ring,hub,...spokes];
  const face = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  const icon = new T.Mesh(face,new T.MeshBasicMaterial({color:0x6cffe1,toneMapped:false,side:T.DoubleSide}));
  icon.name = 'Drive';
  icon.add(new T.Mesh(new T.CircleGeometry(.213,32).translate(0,0,-.021),
    new T.MeshBasicMaterial({color:0x10272a,toneMapped:false})));
  return icon;
}

async function patrolDriver(signal:AbortSignal) {
  for (const file of ['race-driver-lod','race-driver']) {
    if (signal.aborted) break;
    try {
      const data = await loadCityAssetBytes('/assets/kart-royale/karts/'+file+'.glb',{signal});
      if (signal.aborted) break;
      const {scene} = await new GLTFLoader().parseAsync(data,'');
      if (signal.aborted) releaseModels([scene]);
      else return scene;
    } catch (error) {
      if (!signal.aborted && file==='race-driver') console.warn('Kart driver unavailable',error);
    }
  }
}

function patrolVehicle(kind:Patrol['kind'], template:T.Group) {
  const rider = kind==='kart' ? kart(template,true) : null;
  const car = kind==='kart' ? null : kind==='van' ? createStreetVehicle(kind) : createCivilianCar(kind);
  const root = new T.Group();
  const lamps = new T.Group();
  const lens = new T.CylinderGeometry(.056,.068,.085,12);
  const blue = new T.Mesh(lens,new T.MeshBasicMaterial({toneMapped:false}));
  const red = new T.Mesh(lens,new T.MeshBasicMaterial({toneMapped:false}));
  blue.position.x = -.073;
  red.position.x = .073;
  lamps.add(blue,red);
  lamps.position.set(0,kind==='van'?1.985:kind==='hatch'?1.775:kind==='sedan'?1.475:.72, rider ? .779 : 0);
  if (rider) {
    const stem = new T.Mesh(new T.CylinderGeometry(.014,.019,.07,8),new T.MeshStandardMaterial({color:0x27303a}));
    stem.position.y = -.072;
    lamps.add(stem);
  }
  root.add(rider?.root ?? car!.group, lamps);
  let driver:KartDriver|undefined;
  const controls = {steering:0, speed:0, acceleration:0, yawRate:0, braking:false, throttle:0};
  let yaw:number|undefined;
  function update(v:Patrol,time:number,dt:number,calm:boolean,source?:T.Group) {
    root.name = v.unit+' · '+kind;
    const left = calm || Math.sin(12*time)>0;
    blue.material.color.setHex(left?0x488cff:0x14294d);
    red.material.color.setHex(calm || !left ? 0xff3e37 : 0x590a04);
    if (car) car.update(v.distance, v.speed<1, 0, 0, calm);
    if (!rider) return;
    if (!driver && source) {
      driver = new KartDriver(source,'#112d51');
      driver.root.traverse(part => {
        if (!(part instanceof T.Mesh)) return;
        for (const mat of Array.isArray(part.material)?part.material:[part.material]) {
          if (mat.name.startsWith('race_suit')) mat.color.setHex(0x172844);
          if (mat.name.startsWith('helmet_paint')) mat.color.setHex(0xe8eef9);
        }
      });
      rider.body.add(driver.root);
    }
    if (dt>0) {
      const delta = v.yaw-(yaw??v.yaw);
      controls.yawRate = T.MathUtils.clamp(Math.atan2(Math.sin(delta),Math.cos(delta))/dt,-2,2);
      controls.steering = -controls.yawRate*.5;
      controls.speed = v.speed;
    }
    yaw = v.yaw;
    rider.move(controls.steering,v.speed,v.distance,time,0x1554c8,calm);
    driver?.update(controls as Parameters<KartDriver['update']>[0],time,false,calm);
  }
  return {root,update,dispose:()=>car?.dispose()};
}

const paint = [0xe8412a,0x147965,0xfbad19,0x6955ba,0x2879ce];
export function createCityKarts(turi:Pilot, police?:{responder():T.Group}) {
  const group = new T.Group();
  group.name = 'Revolucion · open street karts';
  const stock = new T.Group();
  const shadow = new T.Mesh(new T.CircleGeometry(1,24).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:0x14101d,transparent:true,opacity:.38,depthWrite:false}));
  shadow.position.y = .023;
  const icon = steeringIcon();
  stock.add(shadow,icon);
  function shade(parent:T.Group,kart:boolean) {
    const copy = shadow.clone();
    copy.scale.set(kart ? .81 : 1.22, 1, kart ? 1.12 : 2.62);
    parent.add(copy);
  }

  let template:T.Group | undefined, driver:T.Group | undefined, ready:Promise<void>|undefined;
  const abort = new AbortController();
  const pool:{rig:ReturnType<typeof kart>; symbol:typeof icon}[] = [];
  const pursuit = new Map<string,ReturnType<typeof patrolVehicle>>();
  let aid:ReturnType<typeof createSupportKartView>|undefined;
  const response=new Map<string,ReturnType<typeof createResponseKartView>>();
  let last:Ride|undefined, metres=0, roll=0, previousSpeed=0;
  function update(frame:Frame,dt:number,calm:boolean) {
    if (abort.signal.aborted) return;
    const tour = frame.tour, ride = tour?.ride;
    group.visible = !!tour && !!ride;
    turi.drive(null);
    if (!tour || !ride) { last=undefined; return; }
    for (const parked of pool) parked.rig.root.visible = false;
    for (const vehicle of pursuit.values()) vehicle.root.visible = false;
    const offset = districts[tour.district].yaw;
    // The travel counter always increases for path recording. Only the
    // visual rotation is signed so reversing does not flip the wheels.
    if (ride !== last || ride.active < 0 || ride.distance < metres) metres=roll=previousSpeed=0;
    last=ride;
    roll += (ride.distance-metres) * (ride.speed<0 ? -1 : 1);
    metres=ride.distance;
    const braking=ride.braking || Math.abs(ride.speed)<previousSpeed-.05;
    previousSpeed=Math.abs(ride.speed);
    let used = 0;
    for (const id of ride.near) {
      const current = ride.parked[id];
      const active = id === ride.active;
      const p = toLocal(tour.district,current);
      const x = p.x - frame.player.x, z = p.z - frame.player.z;
      const distance = x*x+z*z;
      if (!active && distance>75*75) continue;
      if (!pool[used]) {
        const rig = kart(template ??= racingTemplate(),false);
        const symbol = icon.clone();
        shade(rig.root,true);
        rig.root.add(symbol);
        pool.push({rig,symbol});
        group.add(rig.root);
      }
      const {rig,symbol} = pool[used++];
      rig.root.visible = true;
      rig.root.position.set(p.x,p.y,p.z);
      rig.root.rotation.y = current.yaw-offset;
      rig.move(active?ride.steer:0,active?ride.speed:0,active?roll:0,frame.elapsed,paint[id%paint.length],calm,active && braking);
      symbol.visible = ride.active < 0 && distance < 32*32;
      if (symbol.visible) {
        symbol.rotation.y = Math.atan2(-x,-z) - rig.root.rotation.y;
        symbol.position.y = 1.32 + (calm?0:.047*Math.sin(frame.elapsed*2.5+id));
        symbol.scale.setScalar(1+Math.min(1.4,distance*.0026));
      }
      if (active) turi.drive(rig.seat);
    }
    // One borrowed crew for the current district. Keep the same parked
    // shuttle in view when leaving the gathering, without a stale aid cue.
    const state = frame.session?.field?.kart;
    if (aid) aid.root.visible = false;
    if (police && state && (state.x-frame.player.x)**2+(state.z-frame.player.z)**2<70**2) {
      if (!aid) {
        aid = createSupportKartView(kart(template ??= racingTemplate(),true),police);
        shade(aid.root,true);
        group.add(aid.root);
      }
      aid.root.visible = true;
      aid.update(state,frame.elapsed,calm,!!tour.walking);
    }
    for (const crew of response.values()) crew.root.visible=false;
    const units=frame.session?.field?.supportKarts;
    if (police && units) for (let slot=0;slot<units.length;slot++) {
      const unit=units[slot];
      if ((unit.x-frame.player.x)**2+(unit.z-frame.player.z)**2>=70**2) continue;
      const key=unit.kind+slot;
      let crew=response.get(key);
      if (!crew) {
        crew=createResponseKartView(police,unit.kind);
        response.set(key,crew);
        shade(crew.frame,true);
        group.add(crew.root);
      }
      crew.root.visible=true;
      crew.update(unit,calm,!!tour.walking);
    }
    if (ride.active < 0) return;
    if (!ready) ready = patrolDriver(abort.signal).then(source => {
      if (source && abort.signal.aborted) releaseModels([source]);
      else driver = source;
    });
    for (let i=0; i<ride.chasers.length; i++) {
      const v = ride.chasers[i], key = i+'-'+v.kind;
      let vehicle = pursuit.get(key);
      if (!vehicle) {
        vehicle = patrolVehicle(v.kind,template ??= racingTemplate());
        pursuit.set(key,vehicle);
        shade(vehicle.root,v.kind==='kart');
        group.add(vehicle.root);
      }
      const local = toLocal(tour.district,v);
      vehicle.root.visible = true;
      vehicle.root.position.set(local.x,local.y,local.z);
      vehicle.root.rotation.y = v.yaw-offset;
      vehicle.update(v,frame.elapsed,dt,calm,driver);
    }
  }
  function dispose() {
    if (abort.signal.aborted) return;
    abort.abort();
    turi.drive(null);
    group.removeFromParent();
    aid?.detach();
    aid = undefined;
    for (const crew of response.values()) crew.detach();
    response.clear();
    for (const vehicle of pursuit.values()) vehicle.dispose();
    if (template) stock.add(template);
    if (driver) stock.add(driver);
    releaseModels([stock, group]);
    group.clear();
    stock.clear();
    pool.length = 0;
    pursuit.clear();
    template = driver = last = undefined;
  }
  return { group, update, dispose, whenIdle:()=>ready??Promise.resolve() };
}
