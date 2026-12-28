import * as T from 'three';
import {formatRouteDistance, navigationGuidance} from '../map/navigationGuidance.mjs';
import {ALBANIAN_STATIONS} from '../radio/stations';
import type {RadioSnapshot} from '../radio/VehicleRadio';
import type {Car, Player, Point} from '../shared/engine.mjs';
import {cabinAssetId} from '../shared/vehicleCabins.mjs';

type TripCar = Pick<Car, 'id'|'x'|'z'|'heading'|'model'|'collectionVehicle'|'racingAsset'|'forceVehicle'>;

/** The simulation supplies fixed, unpaused steps in every driving camera.
 * A new boarding (even of the same car) begins a new trip. */
export class S65Trip {
  private car?: TripCar;
  private tracking = false;
  private x = 0;
  private z = 0;
  private metres = 0;
  private seconds = 0;

  reset() {
    this.car = undefined;
    this.tracking = false;
    this.metres = this.seconds = 0;
  }
  step(car: TripCar | undefined, dt: number) {
    if (car !== this.car) {
      this.reset();
      this.car = car;
      if (car && cabinAssetId(car) === 'benz') {
        this.tracking = true;
        this.x = car.x;
        this.z = car.z;
      }
      return;
    }
    if (!car || !this.tracking) return;
    const moved = Math.hypot(car.x - this.x, car.z - this.z);
    this.x = car.x;
    this.z = car.z;
    // Rebase across teleports, respawns and invalid samples. Even the fastest
    // road car travels less than 1.5 m in one 60 Hz physics tick.
    if (!(dt > 0 && dt <= .15 && moved <= 90 * dt)) return;
    this.metres += moved;
    this.seconds += dt;
  }
  snapshot() {
    return {metres: this.metres, seconds: Math.floor(this.seconds + 1e-9),
      average: this.seconds ? Math.round(3.6 * this.metres / this.seconds) : 0};
  }
}

type ScreenState = {
  route: Point[];
  destination: (Point & {name: string}) | null;
  player: Pick<Player, 'x'|'z'|'heading'|'speed'>;
  radio: RadioSnapshot;
  trip: ReturnType<S65Trip['snapshot']>;
  night: number;
};
const WIDTH = 384, HEIGHT = 240;
const radioStatus = {playing:'LIVE', connecting:'Connecting', off:'Off', unavailable:'Unavailable', paused:'Paused', blocked:'Blocked'};
const day = {panel:'#0a2134', map:'#113751', trip:'#18344a', text:'#ffffff', accent:'#61edff', marker:'#ffbe55'};
const dusk = {panel:'#03070d', map:'#0a1b29', trip:'#0c1823', text:'#b9cfde', accent:'#50b1ca', marker:'#e69449'};

function duration(seconds: number) {
  const pad = (v: number) => String(v).padStart(2, '0');
  const minutes = Math.floor(seconds / 60);
  return minutes >= 60 ? Math.floor(minutes / 60) + 'h ' + pad(minutes % 60) : pad(minutes) + ':' + pad(seconds % 60);
}

// A stroked silhouette remains legible on the small LCD at cockpit distance.
function drawTurn(ctx: CanvasRenderingContext2D, direction: string, color: string) {
  if (!['straight','left','right','uturn'].includes(direction)) return false;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 9;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  if (direction === 'straight') {
    ctx.moveTo(38,58); ctx.lineTo(38,16);
    ctx.moveTo(21,33); ctx.lineTo(38,16); ctx.lineTo(55,33);
  } else if (direction === 'uturn') {
    ctx.moveTo(57,58); ctx.lineTo(57,31); ctx.arc(40,31,17,0,Math.PI,true); ctx.lineTo(23,49);
    ctx.moveTo(13,39); ctx.lineTo(23,49); ctx.lineTo(33,39);
  } else {
    const right = direction === 'right', x = right ? 21 : 56;
    ctx.moveTo(x,58); ctx.lineTo(x,30); ctx.lineTo(right ? 56 : 21,30);
    ctx.moveTo(right ? 42 : 35,16); ctx.lineTo(right ? 56 : 21,30); ctx.lineTo(right ? 42 : 35,44);
  }
  ctx.stroke(); ctx.restore();
  return true;
}

// North-up, including the gap between the car and the nearest mapped road.
// Never draw a shortcut to a shop entrance or across an unmapped block.
function drawRoute(ctx: CanvasRenderingContext2D, {route, player}: ScreenState, colors: typeof day) {
  let x0 = player.x, x1 = x0, z0 = player.z, z1 = z0;
  const count = Math.min(route.length, 128);
  for (let i = 0; i < count; ++i) {
    const {x,z} = route[i];
    x0 = Math.min(x0,x); x1 = Math.max(x1,x);
    z0 = Math.min(z0,z); z1 = Math.max(z1,z);
  }
  const scale = Math.min(98 / Math.max(1,x1-x0), 84 / Math.max(1,z1-z0));
  const px = (x: number) => 315 + (x - (x0+x1)/2) * scale;
  const py = (z: number) => 63 + (z - (z0+z1)/2) * scale;
  ctx.fillStyle = colors.map;
  ctx.fillRect(246,0,138,126);
  ctx.lineWidth = 8;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = colors.accent;
  ctx.beginPath();
  for (let i = 0; i < count; ++i) ctx.lineTo(px(route[i].x), py(route[i].z));
  ctx.stroke();
  if (count === route.length) {
    const end = route[count-1];
    ctx.fillStyle = colors.marker;
    ctx.beginPath(); ctx.arc(px(end.x), py(end.z), 10, 0, 2*Math.PI); ctx.fill();
  }
  ctx.save();
  ctx.translate(px(player.x),py(player.z));
  ctx.rotate(-player.heading);
  ctx.fillStyle = colors.text;
  ctx.strokeStyle = colors.panel;
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(0,-16); ctx.lineTo(13,12); ctx.lineTo(0,7); ctx.lineTo(-13,12);
  ctx.closePath(); ctx.stroke(); ctx.fill();
  ctx.restore();
}

function drawScreen(ctx: CanvasRenderingContext2D, state: ScreenState) {
  const {player, destination, route, radio, trip} = state;
  const colors = state.night > .5 ? dusk : day;
  const text = (value: string, x: number, y: number, size: number, width: number, color = colors.text) => {
    ctx.fillStyle = color;
    ctx.font = 'bold ' + size + 'px sans-serif';
    ctx.fillText(value, x, y, width);
  };
  ctx.fillStyle = colors.panel;
  ctx.fillRect(0,0,WIDTH,HEIGHT);
  ctx.textBaseline = 'middle';
  const speed = Math.round(Math.abs(player.speed) * 3.6);
  // Career objectives can supply a road ribbon without a manual map pin.
  const guide = navigationGuidance(route, player, destination ?? route.at(-1), 'drive');
  if (guide) {
    const next = guide.arrived ? 'Arrived' : guide.direction === 'unavailable' ? 'No route'
      : formatRouteDistance(guide.nextDistance);
    const arrow = drawTurn(ctx, guide.direction, colors.accent);
    text(next, arrow ? 75 : 15, 37, 54, arrow ? 156 : 216, colors.accent);
    text(guide.instruction, 15, 81, 28, 216);
    text(destination?.name || 'Route', 15, 109, 21, 214, colors.marker);
    if (route.length) drawRoute(ctx, state, colors);
  } else {
    text(String(speed), 16, 58, 94, 166, colors.accent);
    text('km/h', 18, 108, 23, 108);
    text('TIRANA', 199, 46, 38, 166);
    text('No route', 201, 89, 26, 166, colors.marker);
  }
  ctx.fillStyle = colors.trip;
  ctx.fillRect(0,126,WIDTH,66);
  ctx.textAlign = 'center';
  const compass = ['N','NE','E','SE','S','SW','W','NW'][Math.round(-player.heading*4/Math.PI) & 7];
  const values = [guide ? String(speed) : compass, formatRouteDistance(trip.metres), duration(trip.seconds), String(trip.average)];
  [guide ? 'km/h' : 'DIR','TRIP','TIME','Ø km/h'].forEach((label, i) => {
    text(label, 48+96*i, 143, 19, 85, colors.accent);
    text(values[i], 48+96*i, 174, 31, 89);
  });
  ctx.textAlign = 'left';
  const station = ALBANIAN_STATIONS.find(s => s.id === radio.station);
  text(station?.name ?? 'Radio', 14, 218, 24, 187);
  text(radioStatus[radio.status], 213, 218, 23, 94, radio.status === 'playing' ? colors.accent : colors.marker);
  text(Math.round(100*radio.volume) + '%', 316, 218, 22, 58);
}

/** The W221 has two coplanar 151 × 94 mm LCD faces with identical, upright
 * full-screen UVs. Bind only the cabin copy, leaving all exterior assets shared. */
export function mountS65Display(cabin: T.Group, read: () => ScreenState) {
  const screen = cabin.getObjectByName('Cabin:Object_19');
  const duplicate = cabin.getObjectByName('Cabin:Object_23');
  if (!(screen instanceof T.Mesh) || screen.material.name !== 'Meshesmiutudigits0041Mtl' ||
      !(duplicate instanceof T.Mesh) || duplicate.material.name !== 'Meshesmiutudigits0081Mtl') return;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH; canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d', {alpha:false});
  if (!ctx) return;
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  const material = new T.MeshBasicMaterial({map:texture, side:T.DoubleSide, toneMapped:false, fog:false});
  material.name = 'S65:COMAND';
  const original = screen.material, visible = duplicate.visible;
  screen.material = material;
  duplicate.visible = false;
  let next = -Infinity, previous = '', lastRoute: Point[] | undefined;
  // Three calls this only for a visible draw, after frustum culling. No
  // independent animation loop, route search, audio stream or camera.
  material.onBeforeRender = () => {
    const now = performance.now();
    if (now < next) return;
    next = now + 100;
    const state = read(), {player, radio, trip, destination} = state;
    const signature = [player.x,player.z,player.heading,Math.round(Math.abs(player.speed)*3.6),
      trip.seconds,trip.metres,trip.average,radio.station,radio.status,radio.volume,
      destination?.name,destination?.x,destination?.z,state.night > .5].join('|');
    if (previous === signature && lastRoute === state.route) return;
    previous = signature; lastRoute = state.route;
    drawScreen(ctx, state);
    texture.needsUpdate = true;
  };
  return () => {
    screen.material = original;
    duplicate.visible = visible;
    material.onBeforeRender = () => {};
    texture.dispose();
    material.dispose();
    canvas.width = canvas.height = 0;
  };
}
