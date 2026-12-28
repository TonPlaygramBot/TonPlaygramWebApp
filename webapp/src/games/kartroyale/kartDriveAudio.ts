import type { Frame } from './renderer';
import type { Racer } from './simulation.mjs';
import { racingPuddleWater, racingRearWheelContacts, racingSprayEnergy, racingTyreSlip, racingTyresDown } from './raceWetContact.mjs';
import { kartTrackMix } from './kartSoundMix.mjs';

const finite = (n: number | undefined) => n && Number.isFinite(n) ? n : 0;
const unit = (n: number) => Math.min(1, Math.max(0, n));
const clampPan = (n: number) => Math.max(-1, Math.min(1, n));

export type Motor = 'sport' | 'touring' | 'cross' | 'electric';

export function motorFamily(id?: string): Motor {
  switch (id) {
    case 'photon': case 'vortex': case 'aegis': case 'ion-02': case 'forge-06': return 'electric';
    case 'oopi': case 'trail-03': return 'cross';
    case 'ooli': case 'aero-04': return 'touring';
    default: return 'sport';
  }
}

// One band-limited waveform per family. A pair of unequal pulses every two
// revolutions adds a little half-order vibration under the exhaust note.
// Electric drive follows wheel speed and has smooth, narrow partials.
export function motorWave(ctx: BaseAudioContext, family: Motor) {
  const real = new Float32Array(41), imaginary = new Float32Array(41);
  if (family === 'electric') {
    imaginary.set([0, 1, .37, .11, .025, .06]);
  } else {
    const uneven = family === 'cross' ? .43 : family === 'sport' ? .19 : .1;
    const tail = family === 'sport' ? .087 : family === 'cross' ? .135 : .21;
    for (let i = 1; i < real.length; i++) {
      const energy = (i % 2 ? uneven : 1) * Math.exp(-i * tail) / Math.sqrt(i);
      // Broad exhaust resonance near the third and fourth orders.
      const pressure = energy * (1 + .84 * Math.exp(-((i - 7) ** 2) / 8));
      real[i] = pressure * Math.cos(.075 * i * i);
      imaginary[i] = pressure * Math.sin(.075 * i * i);
    }
  }
  return ctx.createPeriodicWave(real, imaginary);
}

/** The contact samples are ordered right, left in the forward camera. */
export function wetTyreMix(player:Racer, depth?:Frame['wetDepth']) {
  const speed=Math.abs(finite(player.speed));
  const grounded=racingTyresDown(player);
  const fallback=depth ? null : racingRearWheelContacts(player,racingPuddleWater);
  const spraying=grounded && speed>=6;
  const right=spraying ? depth?.[0] ?? fallback?.[0].depth ?? 0 : 0;
  const left=spraying ? depth?.[1] ?? fallback?.[1].depth ?? 0 : 0;
  const slip=racingTyreSlip(player);
  const a=racingSprayEnergy(speed,right,slip), b=racingSprayEnergy(speed,left,slip);
  const pace=grounded ? unit(speed/42) : 0;
  return {
    water:Math.max(right,left),
    splash:.18*Math.hypot(a,b),
    splashPan:.64*(a-b)/Math.max(.1,a+b),
    film:.042*pace,
    gritHz:2400+pace*1300-700*Math.max(a,b)
  };
}

export function driveMix(frame: Frame, player?: Racer) {
  const family = motorFamily(player?.kartId);
  const electric = family === 'electric';
  const enabled = !frame.retired && frame.actionCareer?.mode !== 'onfoot';
  const running = enabled && !frame.countdown;
  const speed = Math.min(60, Math.abs(finite(frame.speed)));
  const pace = unit(speed / 42);
  const gas = unit(finite(frame.throttle));
  const revs = Math.min(10800, Math.max(1900, finite(frame.powertrain?.rpm) || 1900 + speed * 180));
  const rpm = frame.countdown ? 2200 + gas * 3200 : revs;
  // The last part of a shift feeds the exhaust back in. Revs on the
  // starting grid raise intake pressure even though the wheels are locked.
  const shift = electric ? 0 : unit(finite(frame.powertrain?.shift) / .085);
  const demand = gas * (player?.braking ? .12 : 1 + .13 * unit(finite(player?.acceleration)/20));
  const load = !enabled ? 0 : running ? demand * (1 - .76 * shift) : electric ? 0 : gas * .64;
  const surge = running && (!!player?.boosting || frame.turbo > 0);
  const draft = unit(finite(frame.slipstream) / 1.5);
  const contact = running && !frame.airborne && speed > .2 && (!player || racingTyresDown(player));
  const wet = contact && frame.wetRoad;
  const spray = wet && player ? wetTyreMix(player,frame.wetDepth) : undefined;
  const water = spray?.water ?? 0;
  const slip = contact && player ? racingTyreSlip(player) : 0;
  const roughness = contact ? unit(finite(player?.bumpImpact)) : 0;
  const bed = kartTrackMix(frame, running);
  const braking = contact && player?.braking ? unit(speed / 14) : 0;
  const speedTone = 46 + 7 * speed;
  const pitch = electric ? speedTone : rpm / 120;
  const engine = electric
    ? unit(speed / 4) * (.038 + .048 * load + .02 * braking)
    : .057 + .104 * load + rpm * .000002;
  return {
    running, family, surge, water, pace, pitch,
    splash:spray?.splash ?? 0, splashPan:spray?.splashPan ?? 0,
    engine: enabled ? engine * (running ? 1 : .65) : 0,
    filter: electric ? 1450 : (family === 'touring' ? 330 : 450) + .064 * rpm + load * 1240,
    flutter: electric ? 0 : 4 + 17 * (1 - unit(rpm / 5600)),
    whineHz: electric ? speedTone * 3.02 : 135 + speed * (frame.reversing ? 31 : 12),
    whine: running ? unit(speed / 5) *
      ((electric ? .018 : .007) + load * .01 + braking * .009 + (frame.reversing ? .017 : 0)) : 0,
    intakeHz: 155 + .035 * rpm + load * 145,
    intake: electric ? load * .015 : load * .095,
    windHz: 235 + 650 * pace + (surge ? 480 : 0),
    wind: bed.air * (.72 + .83 * pace) * (1 - draft * .44) + (surge ? .071 : 0),
    roadHz: bed.roadHz * (1 + (wet ? .38 : 0) - roughness * .34),
    rolling: contact ? bed.rolling + roughness * .085 : 0,
    gritHz: spray?.gritHz ?? bed.gritHz,
    grit: contact ? bed.grit + (spray ? spray.film + spray.splash : 0) : 0,
    tireHz: bed.tireHz * (1 - .19 * Math.max(slip,unit(finite(frame.tireSlip)))),
    tireQ: bed.tireQ, tire: contact ? Math.max(bed.tire,.14*slip) * (wet ? .72-.34*water : 1) : 0
  };
}

/** Positive pan is camera right. Approach raises pitch, departure lowers it. */
export function rivalMix(player: Racer, rival: Racer) {
  const dx = rival.x - player.x, dz = rival.z - player.z;
  const height = finite(rival.groundY) + finite(rival.jumpHeight)
    - finite(player.groundY) - finite(player.jumpHeight);
  const distance = Math.hypot(dx, dz, height);
  const cos = Math.cos(finite(player.yaw)), sin = Math.sin(finite(player.yaw));
  // Body yaw is the listener's orientation, but a drifting kart travels
  // along velocityYaw. Only the motion along the sightline bends pitch.
  const speed = finite(rival.speed), heading = finite(rival.velocityYaw ?? rival.yaw);
  const travel = finite(player.velocityYaw ?? player.yaw);
  const vx = speed * Math.sin(heading) - finite(player.speed) * Math.sin(travel);
  const vz = speed * Math.cos(heading) - finite(player.speed) * Math.cos(travel);
  const closing = -(vx * dx + vz * dz) / Math.max(1, distance);
  const family = motorFamily(rival.kartId);
  const pitch = family === 'electric'
    ? 46 + Math.abs(speed) * 7
    : (finite(rival.powertrain?.rpm) || 2000 + Math.abs(speed) * 180) / 60;
  // A close pass has a short, directional air rush. Ignore stacked roads
  // and side-by-side cars holding the same pace. This continuous envelope
  // also works across sparse network snapshots without a crossing trigger.
  const sweep = unit((Math.hypot(vx, vz) - 2) / 15);
  const proximity = unit(1 - distance / 11);
  const rush = .22 * sweep * proximity ** 2 * unit(1 - Math.abs(height) / 3);
  const brightness = family === 'electric' ? 1.4 : family === 'touring' ? 3.2
    : family === 'cross' ? 4.8 : 6.4;
  const lateral=-dx*cos+dz*sin, ahead=dx*sin+dz*cos;
  // A moving rival fades behind the listener after a pass, while a rival
  // approaching from behind stays audible before it draws alongside.
  const behind=unit(-ahead/15)*unit(-closing/8);
  return {
    pan: lateral / Math.hypot(1.6,lateral,.55*ahead,height),
    pitch: pitch * (1 + .14 * clampPan(closing / 34)),
    rush, rushHz: 570 + 630 * proximity + 420 * clampPan(closing / 20),
    cutoff: 165 + pitch * brightness * (.54 + .46 * unit(finite(rival.throttle))),
    volume: .066 * unit(1 - distance / 38) ** 2 * unit(Math.abs(speed) / 6) * (1-.52*behind)
  };
}
