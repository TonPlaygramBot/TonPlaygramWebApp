import * as THREE from 'three';
import { type begin, effects, radius } from './campaign.mjs';
import { hasFoam, slickScale } from './waterCycle.mjs';
import { createWeatherEffects } from './weatherEffects';

type March = ReturnType<typeof begin>;

export function disc(parent: THREE.Object3D, color: number, opacity: number, inner = 0) {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(inner, 1, 56).rotateX(-Math.PI / 2),
    // The square and road decals already bias their depth toward the camera.
    new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3
    })
  );
  mesh.position.y = .055;
  parent.add(mesh);
  return mesh;
}

export function createRallyRings(destination: THREE.Group, mint: number) {
  const ring = disc(destination, 0xffffff, 1, .937);
  const zone = disc(destination, 0xffffff, .25);
  const callArc = disc(destination, mint, 1, .948);
  callArc.scale.setScalar(radius * .918);
  callArc.rotation.y = Math.PI / 2;
  return (session: March['session'], tint: number, size: number) => {
    // The floating guide and progress arc stay available across the call
    // boundary. Free Protest leaves the paving under them unmarked.
    ring.visible = zone.visible = session?.mode !== 'free';
    if (ring.visible) {
      ring.material.color.setHex(tint);
      zone.material.color.setHex(tint);
      zone.material.opacity = session?.calling ? .14 + .14 * session.progress : .25;
      ring.scale.setScalar(size);
      zone.scale.copy(ring.scale);
    }
    callArc.visible = !!session && session.progress > 0;
    if (callArc.visible && session) {
      const segments = Math.round(56 * Math.min(1, session.progress));
      callArc.geometry.setDrawRange(0, 6 * segments);
    }
  };
}

export function createHazardView(scene: THREE.Group) {
  const group = new THREE.Group();
  const weather = createWeatherEffects();
  scene.add(group);
  group.add(weather.group);
  const edge = disc(group, 0xffffff, 1, .96);
  const area = disc(group, 0xffffff, .35);
  const core = disc(group, 0xffffff, .93, .88);
  core.position.y = .105;
  return {
    update(h: March['hazards'][number] | undefined, time: number, reducedMotion: boolean, free: boolean) {
      group.visible = !!h;
      if (!h) return;
      const effect = effects[h.type];
      const warning = h.age < 0;
      // The truck lights and sound announce a wave in Free Protest. The
      // actual spray, foam and weather effects have their own meshes.
      edge.visible = area.visible = !free || (!warning && h.type !== 'haze' && h.type !== 'pulse');
      const dye = h.type === 'water' ? h.waterDye : undefined;
      const color = warning ? 0xff5447 : dye || effect.color;
      group.position.set(h.x, .03, h.z);
      edge.material.color.setHex(color);
      area.material.color.setHex(color);
      edge.scale.set(effect.width, 1, effect.depth);
      area.scale.copy(edge.scale);
      core.visible = edge.visible && h.type === 'water' && (warning || hasFoam(h.age));
      core.scale.set(effect.width * slickScale, 1, effect.depth * slickScale);
      core.material.color.setHex(warning ? 0xffa34e : 0xffffff);
      area.material.opacity = warning ? .21 + (reducedMotion ? 0 : .11 * Math.sin(time * 9)) : .14;
      weather.group.visible = !warning;
      if (!warning) weather.update(h.type, h.age, reducedMotion, dye);
    },
    dispose() {
      weather.dispose();
    }
  };
}
