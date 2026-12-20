import * as THREE from 'three';
import { solveHumanoidLimb } from '../street-career/humanoidRig.mjs';
import { sampleStreetPose, streetPose } from './ensemblePose.mjs';
import { sprayYaw } from './officerSpray';
import type { OfficerContact } from './arcadePose';
import type { begin } from './campaign.mjs';
import type { loadPolice } from './police';

type Police = Awaited<ReturnType<typeof loadPolice>>;
type Officer = ReturnType<Police['officer']>;
type March = ReturnType<typeof begin>;
type Traffic = NonNullable<March['tour']>['traffic'];
type Member = Traffic['crew'][number];
const { smoothstep, lerp, clamp } = THREE.MathUtils;

// Two floor shadows and four smaller shoe contacts in one draw. No new
// textures or shadow-map passes. Strength tapers to zero at the edge.
function groundShadows() {
  const geo = new THREE.CircleGeometry(1,20).rotateX(-Math.PI/2);
  const colour = new Float32Array(geo.getAttribute('position').count*4).fill(1);
  for (let i=7; i<colour.length; i+=4) colour[i] = 0;
  geo.setAttribute('color', new THREE.BufferAttribute(colour,4));
  const material = new THREE.MeshBasicMaterial({
    color:0x110f21, vertexColors:true, transparent:true, opacity:.52, depthWrite:false,
    polygonOffset:true, polygonOffsetFactor:-3
  });
  const mesh = new THREE.InstancedMesh(geo,material,6);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  const matrix = new THREE.Matrix4(), scale = new THREE.Vector3();
  function add(x: number, y: number, z: number, yaw: number, size: number) {
    if (size < .01) return;
    matrix.makeRotationY(yaw).scale(scale.set(size,1,size*1.33)).setPosition(x,y+.027,z);
    mesh.setMatrixAt(mesh.count++,matrix);
  }
  return {mesh,add,dispose() {mesh.dispose();geo.dispose();material.dispose();}};
}

// The existing force assets have Idle and Walk clips only. Keep the mixer
// underneath a distance-driven gait. The stance segment carries the shoe
// backward at street speed, while the other knee folds during its swing.
function streetMotion(actor: Officer, index: number) {
  const body = actor.group, model = body.children[0];
  const bone = (name:string) => model.getObjectByName(name) as THREE.Bone;
  const hips = bone('root'), torso = bone('spine03'), head = bone('head');
  const joints = [hips,torso,head];
  const bones = new Map<string,THREE.Bone>();
  const legs = (['left','right'] as const).map(side=>{
    const sign = side === 'left' ? -1 : 1;
    const suffix = sign < 0 ? 'L' : 'R';
    for (const [joint,name] of Object.entries({
      upleg:'upperleg01',leg:'lowerleg01',foot:'foot',arm:'upperarm01',forearm:'lowerarm01',hand:'wrist'
    })) {
      const part = bone(name+suffix);
      bones.set(side+joint,part);
      joints.push(part);
    }
    const foot = bones.get(side+'foot')!, hand = bones.get(side+'hand')!;
    const rest = body.worldToLocal(foot.getWorldPosition(new THREE.Vector3()));
    const fingers: {part: THREE.Bone, curl: THREE.Quaternion}[] = [];
    hand.traverse(part => {
      if (!(part instanceof THREE.Bone) || !/^finger[2-5]-[123]/.test(part.name)) return;
      const angle = -sign*(part.name.includes('-1') ? .69 : .84);
      const curl = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),angle);
      fingers.push({part,curl:part.quaternion.clone().multiply(curl)});
      joints.push(part);
    });
    return {side,sign,foot,hand,rest,fingers,shoe:new THREE.Quaternion()};
  });
  const tracks = joints.map(joint=>({joint,q:joint.quaternion.clone()}));
  const local = new THREE.Vector3(), target = new THREE.Vector3(), original = new THREE.Vector3();
  const turn = new THREE.Quaternion(), inverse = new THREE.Quaternion(), world = new THREE.Quaternion();
  const rotation = new THREE.Quaternion(), euler = new THREE.Euler();
  const doorSide = index === 0 ? -1 : 1;
  let cue = streetPose();
  let stride = index*.5, speed = 0, posed = false, shown = false;

  function restore() {
    // Undo layers in reverse order, including on zero-duration redraws.
    actor.arcade(null,false);
    if (!posed) return;
    hips.position.copy(original);
    for (const {joint,q} of tracks) joint.quaternion.copy(q);
    posed = false;
  }
  function tilt(joint: THREE.Bone, pitch:number, yaw:number, roll:number) {
    turn.setFromEuler(euler.set(pitch,yaw,roll,'YXZ'));
    turn.premultiply(rotation).multiply(inverse.copy(rotation).invert());
    joint.getWorldQuaternion(world).premultiply(turn);
    joint.quaternion.copy(joint.parent!.getWorldQuaternion(inverse).invert().multiply(world));
  }
  function hide() {
    if (shown) {
      restore();
      cue = streetPose();
    }
    shown = body.visible = false;
    speed = 0;
    stride = index*.5;
  }

  function draw(person:Member, van:boolean, contact:OfficerContact|undefined, player:March['player'],
    elapsed:number, seconds:number, calm:boolean, shade:ReturnType<typeof groundShadows>['add']) {
    if (shown) restore();
    const exit = clamp(person.exit,0,1);
    const free = smoothstep(exit,.75,1);
    const dt = clamp(seconds,0,.1);
    const actual = Math.min(8,Math.hypot(person.vx,person.vz))*free;
    speed = shown ? THREE.MathUtils.damp(speed,actual,actual>speed ? 15 : 23,dt) : actual;
    shown = body.visible = true;
    body.position.set(person.x,person.y,person.z);
    const spraying=free===1 && contact?.pepper?.ownerId===person.id ? contact.pepper : undefined;
    body.rotation.set(0,spraying ? sprayYaw(person.yaw,person,player,spraying.age) : person.yaw,0);
    const running = smoothstep(speed,1.7,4.1), moving = smoothstep(speed,.1,1.3);
    const length = lerp(1.35,2.92,running);
    stride = (stride+dt*Math.min(2.16,speed/length))%1;
    actor.animate(dt,moving*lerp(.49,1,running));
    const folded = 1-smoothstep(exit,.18,.98);
    const transfer = Math.sin(Math.PI*exit);
    const step = calm ? 0 : moving*free;
    const cycle = (stride-.15)*Math.PI*2;
    if (folded || step || transfer>.001) {
      posed = true;
      for (const {joint,q} of tracks) q.copy(joint.quaternion);
      original.copy(hips.position);
      body.getWorldQuaternion(rotation);
      for (const leg of legs) leg.foot.getWorldQuaternion(leg.shoe);

      // Lower into the seat, shift over the outside foot, then straighten.
      // The same animation runs in reverse when the vehicle collects them.
      body.worldToLocal(hips.getWorldPosition(local));
      local.y -= folded*(van ? .32 : .46) + .061*transfer +
        step*(.083+.04*running+(.018+.027*running)*Math.cos(2*cycle));
      local.x += .056*doorSide*transfer + step*.033*Math.cos(cycle);
      hips.position.copy(hips.parent!.worldToLocal(body.localToWorld(local)));
      const lean = .48*folded + .23*transfer + step*(.058+.19*running);
      tilt(torso,-lean,.13*step*Math.sin(cycle),-.16*doorSide*transfer-.044*step*Math.cos(cycle));
      tilt(head,.57*lean,-.095*step*Math.sin(cycle),.08*doorSide*transfer);

      const stance = lerp(.55,.285,running);
      for (const {side,sign,foot,hand,rest,fingers,shoe} of legs) {
        const phase = (stride+(sign<0 ? .5 : 0))%1;
        const swing = Math.max(0,(phase-stance)/(1-stance));
        const progress = swing ? 1-smoothstep(swing,0,1) : phase/stance;
        const travel = (progress-.5)*stance*length;
        const lift = Math.sin(Math.PI*swing)*(.14+.25*running)*(1.29-.64*swing);
        const outside = sign === doorSide;
        const plant = outside ? smoothstep(exit,.05,.59) : smoothstep(exit,.34,.92);
        const seat = 1-plant;
        body.worldToLocal(foot.getWorldPosition(local));
        target.set(sign*(.136+.031*seat),
          rest.y + seat*(van ? .30 : .18) + .13*Math.sin(plant*Math.PI) + lift*step,
          rest.z - .415*seat + travel*step);
        local.lerp(target,Math.max(step,1-free));
        solveHumanoidLimb(model,bones,side,body.localToWorld(local),true);
        foot.quaternion.copy(foot.parent!.getWorldQuaternion(inverse).invert().multiply(shoe));
        if (lift) tilt(foot,-lift*step*.88,0,0);

        // Counter-swing follows the opposite foot. Keep the inside elbow
        // tucked while clearing the door, then hand over to the contact pose.
        body.worldToLocal(hand.getWorldPosition(local));
        target.set(sign*(.295+(outside ? .14 : -.056)*transfer),
          1.01+.05*running+Math.max(0,travel)*.56*step-.24*folded+.19*transfer,
          -.20-travel*.68*step-.10*folded-.15*transfer);
        local.lerp(target,Math.max(step,1-free));
        solveHumanoidLimb(model,bones,side,body.localToWorld(local));
        for (const {part,curl} of fingers) {
          part.quaternion.slerp(curl,.36*folded+step*(.45+.55*running));
        }
      }
    }
    // On foot the two officers use the same fatigue and withdrawal layer
    // as the crowd. Returning to a seat gives the door animation priority.
    if (free === 1) sampleStreetPose(cue,person,null,contact,elapsed,dt,calm);
    actor.arcade(person.duel,calm,free === 1 ? contact : undefined,person.id,free === 1 ? cue : undefined);
    shade(person.x,person.y,person.z,body.rotation.y,.55*exit);
    for (const {foot,rest} of legs) {
      body.worldToLocal(foot.getWorldPosition(local));
      const intensity = 1-smoothstep(local.y-rest.y,.01,.21);
      local.applyQuaternion(body.quaternion).add(body.position);
      shade(local.x,person.y,local.z,body.rotation.y,.18*exit*intensity);
    }
  }
  return {draw,hide};
}

export function createPatrolCast(police: Awaited<ReturnType<typeof loadPolice>>) {
  const group = new THREE.Group(), shadows = groundShadows();
  group.name = 'Street patrol crew';
  group.add(shadows.mesh);
  const pool = new Map<string,ReturnType<typeof streetMotion>>();
  let disposed = false;
  let activeCar: Traffic['car'] = null;

  function update(s:March,dt:number,calm:boolean) {
    if (disposed) return;
    const traffic = s.tour?.walking && s.tour.traffic;
    const car = traffic ? traffic.car : null;
    if (car !== activeCar) {
      for (const rig of pool.values()) rig.hide();
      activeCar = car;
    }
    shadows.mesh.count = 0;
    group.visible = false;
    for (let i=0; i<2; i++) {
      const person = traffic && traffic.crew[i];
      const key = person ? person.unit + i : '';
      let rig = pool.get(key);
      if (!car || !person || !person.visible || car.phase === 'depart') {
        rig?.hide();
        continue;
      }
      if (!rig) {
        const officer = police.officer(person.id,person.unit);
        group.add(officer.group);
        rig = streetMotion(officer,i);
        pool.set(key,rig);
      }
      group.visible = true;
      rig.draw(person,car.kind==='van',s.contact,s.player,s.elapsed ?? 0,dt,calm,shadows.add);
    }
    shadows.mesh.visible = shadows.mesh.count>0;
    if (shadows.mesh.visible) shadows.mesh.instanceMatrix.needsUpdate = true;
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const rig of pool.values()) rig.hide();
    pool.clear();
    activeCar = null;
    group.removeFromParent();
    group.clear();
    // The police pool owns its GLBs, skin textures, mixers and skeletons.
    shadows.dispose();
  }
  return {group,update,dispose};
}
