import {groundHeight} from '../../tirana-east/terrainCore.mjs';
import { MOTOR } from './playerCore.mjs';
import { vehicleSeparation, vehicleSize } from '../shared/trafficSimulation.mjs';
import { driverSocket, driverPoint, driverWheel } from '../shared/driverView.mjs';
/** Anchors in metres, forward = -Z, right = +X, relative to the simulation car.
 * The existing city-car GLB has seats/dashboard/steering; generic models use a
 * documented authored basic cabin, not a claimed detailed original interior. */
export const VEHICLE_ANCHORS = Object.freeze({
  doors: [
    { x: -1.65, y: 0, z: 0.15 },
    { x: 1.65, y: 0, z: 0.15 }
  ],
  seat: { x: -0.38, y: 0.5, z: 0.12 },
  eye: { x: -0.38, y: 1.18, z: 0.04 },
  wheel: { x: -0.38, y: 0.94, z: -0.54 },
  maxSpeed: 2.5
});
function doorAnchors(car) {
  const bus = car.model === 'tirana-bus';
  const x = bus ? 1.9 : vehicleSize(car).width / 2 + .65;
  const z = bus ? -7.2 : car.forceVehicle?.includes('van') ? -1.2 : .15;
  return [{ x: -x, y: 0, z }, { x, y: 0, z }];
}
// Reuse the cabin/seat profiles merged on main in #25857. The Blender wheel is
// centred at (0, -.40, -.39) relative to the canonical driver eye.
export const vehicleAnchors = (car) => {
  const eye = driverSocket(car);
  return {
    ...VEHICLE_ANCHORS,
    doors: doorAnchors(car),
    eye: { x: eye.x, y: eye.y, z: eye.z },
    seat: { x: eye.x, y: eye.y - 0.55, z: eye.z - 0.02 },
    wheel: driverWheel(car),
    // Footwell ankle targets; vehicle assets do not expose named pedal sockets.
    leftPedal: {x:eye.x-.13,y:Math.max(.13,eye.y-1.02),z:driverWheel(car).z-.12},
    rightPedal: {x:eye.x+.13,y:Math.max(.13,eye.y-1.02),z:driverWheel(car).z-.12}
  };
};
export const carPoint = (car, p) => driverPoint(car, p);
export const STEERING_WHEEL_AXIS=Object.freeze({x:0,y:.18/Math.hypot(.18,1),z:1/Math.hypot(.18,1)});
export const steeringWheelAngle=car=>-Math.max(-1,Math.min(1,Number.isFinite(car.steering)?car.steering:0))*1.7;
export const steeringWheelRadius=car=>car.model==='tirana-bus'?.24:.215;
/** The same rim rotation rendered by DriverInterior, including terrain tilt. */
export function steeringWheelContacts(car,sample=groundHeight){
  const hub=driverWheel(car),angle=steeringWheelAngle(car),radius=steeringWheelRadius(car);
  const c=Math.cos(angle),s=Math.sin(angle),axis=STEERING_WHEEL_AXIS;
  const point=side=>driverPoint(car,{x:hub.x+side*radius*c,y:hub.y+side*radius*axis.z*s,z:hub.z-side*radius*axis.y*s},sample);
  return {left:point(-1),right:point(1)};
}
// Check the whole gap from the sill to the pavement, including the player's
// shoulders. A centre-distance test misses the front and rear of long vehicles.
const doorRadius = MOTOR.radius + .04;
const doorStep = MOTOR.step + .1;
function trafficBlocks(state, car, from, to) {
  const dx = to.x - from.x, dz = to.z - from.z;
  const passage = {
    x: (from.x + to.x) / 2, z: (from.z + to.z) / 2,
    w: Math.hypot(dx, dz) + 2 * doorRadius, d: 2 * doorRadius,
    heading: Math.atan2(-dz, dx)
  };
  const blocks = other => other !== car && (car.id == null || other.id !== car.id)
    && vehicleSeparation(passage, other);
  // Twelve metres covers half the 18 m bus plus the passage. Read live
  // positions so a late vehicle handoff cannot leave the corridor blocked.
  for (const group of [state.cars, state.traffic, state.units]) {
    for (const other of group) {
      if (Math.abs(other.x - passage.x) > 12 || Math.abs(other.z - passage.z) > 12) continue;
      if (blocks(other)) return true;
    }
  }
  return Boolean(state.rival && blocks(state.rival));
}

function accessibleLanding(state, car, world, sill, point) {
  // The door can be seven metres from the vehicle origin on a sloping road.
  // Compare against its own support plane, not the centre of the bus.
  const floor = point.y;
  const y = world.surface(point.x, point.z, floor + doorStep);
  if (!Number.isFinite(y) || Math.abs(y - floor) > doorStep) return null;
  const landing = { ...point, y };
  if (!world.clearance(landing, MOTOR.standing, doorRadius) ||
      trafficBlocks(state, car, sill, landing) ||
      !world.clear({ ...sill, y: sill.y + .6 }, { ...landing, y: y + .6 })) return null;
  return landing;
}

function sillPoint(car, door) {
  return carPoint(car, { ...door, x: Math.sign(door.x) * vehicleSize(car).width / 2 });
}

export function entryPoint(state, car, world, side) {
  const door = doorAnchors(car)[side];
  if (!door) return null;
  return accessibleLanding(state, car, world, sillPoint(car, door), carPoint(car, door));
}

export function exitPoint(state, car, world, accept) {
  const halfWidth = vehicleSize(car).width / 2;
  for (const door of doorAnchors(car)) {
    const sill = sillPoint(car, door);
    const x = Math.sign(door.x) * (halfWidth + .9);
    for (const offset of [0, .75, -.75]) {
      const point = carPoint(car, { x, y: 0, z: door.z + offset });
      const landing = accessibleLanding(state, car, world, sill, point);
      if (landing && (!accept || accept(landing))) return landing;
    }
  }
  return null;
}
// An empty vehicle must stop receiving traffic AI commands. Keep its object
// and collision shape in the city even if entry is cancelled or interrupted.
export function releaseTrafficCar(state, car) {
  const index=state.traffic.indexOf(car);
  if(index<0 && !state.cars.includes(car))return false;
  if(index>=0)state.traffic.splice(index,1);
  if(!state.cars.includes(car))state.cars.push(car);
  car.npcDriver=false;
  car.driver=null;
  car.speed=car.vx=car.vz=car.yawRate=car.steering=car.steerAngle=0;
  car.braking=true;
  return true;
}

export function takeVehicle(state, p, car) {
  // One object, one simulation list and one driver. Commit only after validation.
  if (
    (car.driver && car.driver !== 'npc') || car.destroyed || car.burning || p.aircraftId ||
    p.carId ||
    Math.abs(car.speed) > VEHICLE_ANCHORS.maxSpeed
  )
    return false;
  const traffic = state.traffic.indexOf(car);
  const unit = state.units.indexOf(car);
  if (traffic < 0 && unit < 0 && !state.cars.includes(car)) return false;
  if (traffic >= 0) {
    state.traffic.splice(traffic, 1);
    state.cars.push(car);
  }
  if (unit >= 0) { state.units.splice(unit,1); if(!state.cars.includes(car))state.cars.push(car); }
  let passenger = 0;
  for (const n of state.npcs)
    if (n.unit === car.id && n.motion === 'drive') {
      n.unit = undefined;
      n.motion = 'walk';
      n.deployed = true;
      const side=passenger%2?1:-1;
      n.x = car.x + side*2.3;
      n.z = car.z + Math.floor(passenger++/2)*1.2;
      n.speed = 0;
    }
  car.npcDriver = false;
  car.responding = false;
  car.target = null;
  car.responseTarget = null;
  car.responsePhase = 'patrol';
  car.responsePath = [];
  car.path = [];
  car.pathIndex = 0;
  car.arrivedAt = undefined;
  car.driver = p.id;
  car.speed = 0;
  car.vx = 0;
  car.vz = 0;
  car.yawRate = car.steering = car.steerAngle = 0;
  car.slip = 0;
  car.braking = car.handbraking = false;
  p.carId = car.id;
  p.x = car.x;
  p.z = car.z;
  p.heading = car.heading;
  return true;
}
