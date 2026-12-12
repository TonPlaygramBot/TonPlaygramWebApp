import * as THREE from 'three';
import { gripPoint, kits, type ArcadePose, type Effect, type Kit, type Shot, type startArcade } from './arcade.mjs';

type Actor = { x: number; z: number };
type Frame = { player: Actor; duel?: ReturnType<typeof startArcade> | null };

const { sin, cos, PI } = Math;
const { smoothstep } = THREE.MathUtils;
const foam = 0xffc874, ink = 0xff1273, violet = 0xa36bff, mint = 0x5cfff1;
const colorOf = (kind: string) => kind === 'chalk' ? foam : kind === 'ink' ? ink : kind === 'bloom' ? violet : mint;

// The third matrix column stores fade for short-lived contact marks.
// The quad only uses its local X and Y axes.
function rippleMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -3,
    vertexShader: `
      varying vec2 p;
      varying vec3 pigment;
      varying float fade, style;
      void main(){
        p = position.xy;
        pigment = instanceColor;
        fade = length(instanceMatrix[2].xyz);
        style = step(.9, pigment.r) * (1. - step(.14, pigment.g));
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      varying vec3 pigment;
      varying float fade, style;
      void main(){
        float a = atan(p.y, p.x);
        float r = length(p);
        float tooth = pow(max(0.,sin(a*14. + 2.*sin(a*5.))), 6.);
        float taper = .49 + .30 * tooth + .08 * sin(a*7.);
        float wet = 1. - smoothstep(taper-.05,taper+.04,r);
        float ring = 1. - smoothstep(.012,.065,abs(r - .7));
        float spark = tooth * (1. - smoothstep(.52,.96,r));
        float shape = mix(.94*ring + spark + wet*.24, wet + spark*.44, style);
        vec3 tint = mix(pigment,vec3(1.),.46*ring*(1.-style) + .23*max(0.,p.y));
        gl_FragColor = vec4(tint,min(1.,shape) * fade);
        #include <colorspace_fragment>
      }`
  });
}

// One flat pool and three translucent curling ribbons per bloom. The effect
// uses the zone's actual radius and lifetime so the edge never drifts.
function aurora() {
  const geometry = new THREE.PlaneGeometry(2, 2, 48, 2);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2,
    vertexShader: `
      varying vec2 p;
      varying float pulse, alpha, strand;
      void main() {
        p = position.xy;
        strand = mod(float(gl_InstanceID),4.);
        pulse = instanceColor.r;
        alpha = instanceColor.g;
        vec3 vertex = vec3(p.x,0.,-p.y);
        if (strand > .5) {
          float u = uv.x;
          float a = strand * 2.094395 + pulse * .86 + 2.52*u;
          float radius = .47 + .38*u + .08*sin(a*3.+pulse);
          float height = (.14 + .29*uv.y) * sin(3.14159*u) + .055 * (1.+cos(4.*a));
          vertex = vec3(cos(a)*radius, height, sin(a)*radius);
        }
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(vertex,1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      varying float pulse, alpha, strand;
      void main() {
        float brightness, opacity;
        if (strand < .5) {
          float r = length(p);
          if (r > 1.) discard;
          float a = atan(p.y,p.x);
          float rim = 1. - smoothstep(.012,.045,abs(r-.94));
          float wave = .5 + .5*sin(24.*r + sin(a*6. + pulse) - 2.*pulse);
          brightness = rim + wave * .37;
          opacity = (.29 + .53*rim + .18*wave) * smoothstep(0.,.08,1.-r);
        } else {
          brightness = .6 + .3*sin(p.x*12.+pulse) + .1*p.y;
          opacity = (1.-p.x*p.x) * (1.-p.y*p.y) * .56;
        }
        vec3 tint = mix(vec3(.27,.027,1.),vec3(.53,1.,.97),brightness*brightness);
        gl_FragColor = vec4(tint,opacity*alpha);
        #include <colorspace_fragment>
      }`
  });
  material.forceSinglePass = true;
  return new THREE.InstancedMesh(geometry, material, 12);
}

function panelMaterial(glass: boolean) {
  return new THREE.ShaderMaterial({
    transparent: glass, depthWrite: !glass, toneMapped: false,
    uniforms: { glass: { value: glass } },
    vertexShader: `
      varying vec2 panel;
      varying float light;
      void main() {
        panel = uv;
        light = .73 + .22*normal.y + .06*normal.x;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      uniform bool glass;
      varying vec2 panel;
      varying float light;
      void main() {
        vec2 p = abs(panel * 2. - 1.);
        float edge = max(p.x,p.y);
        vec3 accent = glass ? vec3(.04,.86,.95) : vec3(1.,.55,.035);
        vec3 body = glass ? vec3(.21,.54,.77) : vec3(.036,.066,.108);
        float shine = smoothstep(.8,.98,sin((panel.x-.46*panel.y)*16.));
        float chevron = step(.5,fract((panel.x + panel.y*.62)*10.));
        float band = 1.-smoothstep(.04,.052,abs(p.y - .77));
        vec3 color = mix(body + .055*shine,accent,band*chevron);
        color = mix(color,accent,step(.94,edge));
        gl_FragColor = vec4(color*light,glass ? min(1., .22+.18*shine+band*chevron+step(.94,edge)) : 1.);
        #include <colorspace_fragment>
      }`
  });
}

export function createArcadeEffects() {
  const group = new THREE.Group();
  group.visible = false;
  group.name = 'Revolucion · arcade';
  const pebble = new THREE.IcosahedronGeometry(1);
  const vertices = pebble.getAttribute('position');
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    const distort = 1 + .135*sin(3*x + y*4 + z*5);
    vertices.setXYZ(i, x*distort, .82*y*distort, .91*z*distort);
  }
  pebble.computeVertexNormals();
  const chalk = new THREE.InstancedMesh(pebble,
    new THREE.MeshStandardMaterial({ color: foam, roughness: .93, emissive: 0x42200c }), 9);
  const paint = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12),
    new THREE.MeshStandardMaterial({ color: ink, roughness: .14, metalness: .24, emissive: 0x93003b }), 9);
  const pod = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),
    new THREE.MeshStandardMaterial({ color: 0x9dbdff, roughness: .23, emissive: 0x5810ff }), 9);
  const rings = new THREE.InstancedMesh(new THREE.TorusGeometry(1, .062, 6, 36),
    new THREE.MeshBasicMaterial({ toneMapped: false }), 10 + 201);
  // One billboard batch for all luminous arcade items. The halo follows
  // the item's centre while the solid geometry keeps its own orientation.
  const lights = new THREE.InstancedMesh(new THREE.PlaneGeometry(2,2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 p;
      varying vec3 glow;
      void main() {
        p = position.xy;
        vec4 eye = modelViewMatrix * instanceMatrix[3];
        eye.xy += p*length(instanceMatrix[0].xyz);
        glow = instanceColor;
        gl_Position = projectionMatrix*eye;
      }`,
    fragmentShader: `
      varying vec2 p;
      varying vec3 glow;
      void main() {
        float d = dot(p,p);
        gl_FragColor = vec4(glow,.66 * exp(-5.*d)*(1.-smoothstep(.61,1.,d)));
        #include <colorspace_fragment>
      }`
  }), 13);
  const flecks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),
    new THREE.MeshBasicMaterial({ toneMapped: false }), 16*12 + 8*4);
  const ripple = new THREE.InstancedMesh(new THREE.PlaneGeometry(2,2), rippleMaterial(), 16);
  ripple.material.forceSinglePass = true;
  const pools = aurora();
  const box = new THREE.BoxGeometry();
  const solid = new THREE.InstancedMesh(box, panelMaterial(false), 2);
  const pane = new THREE.InstancedMesh(box, panelMaterial(true), 2);
  const batches = [chalk, paint, pod, flecks, ripple, pools, solid, pane, rings, lights];
  const pose = new THREE.Object3D(), color = new THREE.Color();
  // An instanced bound computed on the first frame is stale once objects
  // move. The scene's depth test still occludes all particles behind props.
  for (const batch of batches) {
    batch.frustumCulled = false;
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    batch.count = 0;
    group.add(batch);
  }

  function put(mesh: THREE.InstancedMesh, tint?: THREE.Color) {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    pose.updateMatrix();
    mesh.setMatrixAt(mesh.count, pose.matrix);
    if (tint) mesh.setColorAt(mesh.count, tint);
    mesh.count++;
  }

  function show(kind: Kit, charge: number) {
    const radius = kits[kind].radius;
    if (kind === 'chalk') {
      pose.scale.setScalar(radius);
      put(chalk);
    } else if (kind === 'pad') {
      pose.scale.setScalar(radius * .8);
      put(rings,color.setHex(mint));
      pose.scale.setScalar(radius * .64);
      put(rings,color.setHex(0xecffb9));
    } else if (kind === 'ink') {
      pose.scale.setScalar(radius * (1 + .55*charge));
      put(paint);
    } else {
      pose.scale.set(radius*.8, radius*1.28, radius*.8);
      put(pod);
    }
    if (kind === 'chalk') return;
    pose.scale.setScalar(kind === 'pad' ? .39 : .31 + .18*charge);
    put(lights,color.setHex(colorOf(kind)));
  }

  // The marchers have no physical panel on their rig. Make their guard
  // window readable in the same plane as the virtual collision surface.
  function guardRing(actor: Actor, state: ArcadePose) {
    if (!(state.guard > .2) || state.fall) return;
    const angle = state.facing;
    pose.position.set(actor.x+.37*sin(angle),.77+.34*state.guard,actor.z-.37*cos(angle));
    pose.rotation.set(0,-angle,0);
    pose.scale.set(.36,.57,.08);
    put(rings,color.setHex(0x8eefff));
  }

  function held(actor: Actor, state: ArcadePose, calm: boolean) {
    const { action, facing } = state;
    const kind = action?.kind ?? state.selected;
    if (!kind || state.fall || state.reach || state.guard > .2) return;
    if (kind !== 'pad' && (action?.spent || !state.ammo[kind])) return;
    const point = gripPoint(actor,state);
    pose.position.set(point.x, point.y, point.z);
    const t = calm ? 0 : action?.age ?? 0;
    pose.rotation.set(kind === 'pad' ? -.16 : .21, -facing, t*2);
    show(kind, action?.charge ?? 0);
  }

  function shot(item: Shot, calm: boolean) {
    const { x, y, z, age, kind } = item;
    const t = calm ? 0 : age;
    pose.position.set(x, y, z);
    pose.rotation.set(t*8, t*5, .52+t*4);
    show(kind, 0);
    if (calm) return;
    color.setHex(colorOf(kind));
    for (let i = 1; i <= 4; i++) {
      const lag = i * .008;
      if (age <= lag) break;
      pose.position.set(x-item.vx*lag, y-item.vy*lag, z-item.vz*lag);
      pose.scale.setScalar((5-i)*.017);
      put(flecks,color);
    }
  }

  function burst(hit: Effect, calm: boolean, duel: ReturnType<typeof startArcade>) {
    const { x, y, z, age, kind, material, result, id } = hit;
    if (result === 'interrupted' || !material) return;
    const floor = material === 'asphalt' || y < .12;
    const radius = (kind === 'ink' ? .265 : .32) * (calm ? 1 : .32 + .68*smoothstep(age, 0, .16));
    const fade = 1-smoothstep(age, .23, .7);
    const mark = hit.paint;
    let yaw = mark?.panelZ != null ? 0 : Math.atan2(-hit.dx, -hit.dz);
    const elevation = mark ? .045 : Math.max(y,.053);
    pose.position.set(x, floor ? elevation : y, mark?.panelZ ?? z);
    if (mark && hit.target != null) {
      const actor = duel.actors[hit.target];
      if (!actor || actor.hidden || actor.visible === false || actor.held || actor.duel.fall) return;
      if (material === 'shield' && actor.duel.guard <= .2) return;
      // Follow both translation and rotation, keeping the short-lived
      // flecks at the original point while the colour travels with the rig.
      const turn = mark.facing - actor.duel.facing;
      const dx = x - mark.x, dz = z - mark.z;
      const depth = material === 'shield' ? .86 : .76;
      pose.position.x = actor.x + depth * (cos(turn)*dx + sin(turn)*dz);
      pose.position.z = actor.z + depth * (cos(turn)*dz - sin(turn)*dx);
      yaw += turn;
    }
    pose.rotation.set(floor ? -PI/2 : 0, floor ? 0 : yaw, id*2.4);
    pose.scale.set(radius, radius, mark ? 1-smoothstep(age, mark.life-.47, mark.life) : fade);
    color.setHex(!mark && result === 'blocked' ? mint : colorOf(kind));
    put(ripple,color);
    if (calm || !fade) return;
    for (let i = 0; i < 12; i++) {
      const a = 2.39996*i + id*1.73;
      const r = (.22 + (i%5)*.093) * (1-Math.exp(-age*8));
      const lift = r * (1.22 + .41*cos(4*a)) - 2.7*age*age;
      const size = (.024 + .013*(i%3))*fade;
      pose.position.set(x+r*cos(a),Math.max(.04, y+lift),z+r*sin(a));
      pose.rotation.set(a, age*7, a + age*4);
      pose.scale.set(size, size*(kind === 'ink' ? 1.24 : 2.16),size);
      put(flecks,color);
    }
  }

  return {
    group,
    update({duel,player}: Frame, calm: boolean) {
      for (const mesh of batches) mesh.count = 0;
      group.visible = !!duel;
      if (!duel) return;
      held(player,duel.player,calm);
      if (duel.player.selected) guardRing(player,duel.player);
      if (duel.engaged || duel.partner >= 0) for (const actor of duel.actors) {
        if (actor.faction === 'marcher' && actor.visible !== false && !actor.held && !actor.hidden && actor.duel)
          guardRing(actor,actor.duel);
      }
      let pads = 0;
      if (duel.engaged) for (const actor of duel.actors) {
        if (actor.visible === false || actor.hidden || actor.held || actor.duel?.action?.kind !== 'pad') continue;
        held(actor,actor.duel,calm);
        if (++pads === 4) break;
      }
      for (const item of duel.shots) shot(item,calm);
      for (const hit of duel.effects) burst(hit,calm,duel);
      pose.rotation.set(0,0,0);
      for (const zone of duel.zones) {
        if (zone.age < 0 || zone.age >= zone.life) continue;
        pose.position.set(zone.x, Math.max(.045,zone.y), zone.z);
        pose.scale.setScalar(zone.radius);
        const fade = smoothstep(zone.life-zone.age,0,.5);
        color.setRGB(calm ? 0 : zone.age*2.35, fade, 0);
        for (let i=0; i<4; i++) put(pools,color);
      }
      for (const wall of duel.walls) {
        pose.position.set((wall.minX+wall.maxX)/2, (wall.minY+wall.maxY)/2, (wall.minZ+wall.maxZ)/2);
        pose.scale.set(wall.maxX-wall.minX, wall.maxY-wall.minY, wall.maxZ-wall.minZ);
        put(wall.material === 'glass' ? pane : solid);
      }
      group.visible = false;
      for (const batch of batches) {
        batch.visible = batch.count > 0;
        if (!batch.visible) continue;
        group.visible = true;
        batch.instanceMatrix.needsUpdate = true;
        if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
      }
    },
    dispose() {
      group.removeFromParent();
      group.clear();
      for (const batch of batches) {
        batch.dispose();
        if (batch !== pane) batch.geometry.dispose();
        batch.material.dispose();
      }
    }
  };
}
