import { MathUtils, PerspectiveCamera, Vector3 } from 'three';

type Look = { yaw: number; pitch: number; active: boolean };
const finite = (p?: Vector3 | null): p is Vector3 =>
  !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);
const clamp = MathUtils.clamp;

/**
 * Keep the bottom seat at +Z. For a point relative to the target, its
 * distance along the viewing direction is distance - back. Solve both
 * perspective inequalities for distance, including the near player edge.
 * Inputs are the scaled playfield and the outside dice lane in world units.
 */
export function ludoSeatDistance(
  camera: PerspectiveCamera,
  half: number,
  height: number,
  tilt: number,
  offsetX: number,
  offsetZ: number,
  targetHeight: number
) {
  const vertical = Math.tan(MathUtils.degToRad(camera.fov / 2)) / camera.zoom;
  const horizontal = vertical * Math.max(0.05, camera.aspect);
  const sin = Math.sin(tilt),
    cos = Math.cos(tilt);
  let distance = 0;
  for (let i = 0; i < 4; i++) {
    const y = (i & 1 ? height : 0) - targetHeight;
    const z = (i & 2 ? half : -half) - offsetZ;
    const back = sin * y + cos * z;
    distance = Math.max(
      distance,
      back +
        Math.max(
          camera.near + 0.02,
          (half + Math.abs(offsetX)) / (horizontal * 0.94),
          Math.abs(y * cos - z * sin) / (vertical * 0.78)
        )
    );
  }
  return distance;
}

/** One writer for the seated view. The overhead view retains OrbitControls.
 * Update world matrices before projecting badges or casting selection rays. */
export function createLudoSeatCamera(
  camera: PerspectiveCamera,
  target: Vector3,
  radius: number,
  die: number
) {
  const homeNear = camera.near;
  const desired = new Vector3(),
    aim = new Vector3(),
    focus = new Vector3();
  const shotPosition = new Vector3(),
    shotTarget = new Vector3();
  let scale = 1,
    tilt = 0,
    initialized = false,
    inShot = false;
  let blocked = false,
    returning = 1,
    response = 8;
  const restoreNear = () => {
    if (camera.near === homeNear) return;
    camera.near = homeNear;
    camera.updateProjectionMatrix();
  };
  function interrupt() {
    blocked = true;
    inShot = false;
    returning = 1;
    restoreNear();
  }
  return {
    interrupt,
    center() {
      interrupt();
      scale = 1;
    },
    zoom(factor: number) {
      if (!(factor > 0) || !Number.isFinite(factor)) return;
      interrupt();
      scale = clamp(scale * factor, 0.68, 1.34);
    },
    transition(ms: number) {
      response = ms > 0 ? 5 / (ms / 1000) : Infinity;
    },
    /** The authored close-up is already a camera pose. Reapplying orbit
     * limits here would push impact shots behind a player or into the table. */
    shot(active: boolean, reduced: boolean, gesture: boolean) {
      if (!active) blocked = false;
      if (!active || blocked || reduced || gesture) return false;
      inShot = true;
      if (camera.near > 0.025) {
        camera.near = 0.025;
        camera.updateProjectionMatrix();
      }
      return true;
    },
    update(
      eye: Vector3 | null,
      home: Vector3,
      action: Vector3 | null,
      surface: number,
      look: Look,
      seconds: number,
      reduced: boolean
    ) {
      const dt = clamp(seconds, 0, 0.1);
      if (inShot) {
        shotPosition.copy(camera.position);
        shotTarget.copy(target);
        returning = 0;
        inShot = false;
        restoreNear();
      }
      // Follow the local seat height without inheriting hand/throw jitter.
      const elevation = finite(eye) ? Math.atan2(eye.y - surface, Math.max(0.01, eye.z - home.z)) : 0.78;
      const portrait = clamp((1.1 - camera.aspect) / 0.65, 0, 1);
      const nextTilt = clamp(elevation, 0.64 + portrait * 0.2, 0.98);
      const instant = !initialized || reduced;
      tilt = MathUtils.lerp(tilt, nextTilt, instant ? 1 : 1 - Math.exp(-5 * dt));
      const follow = !reduced && !look.active && finite(action) ? action : home;
      const x = clamp((follow.x - home.x) * 0.34, -radius * 0.19, radius * 0.19);
      const z = clamp(home.z + (follow.z - home.z) * 0.34, -radius * 0.2, radius * 0.2);
      const height = clamp(home.y - surface, die * 0.35, die);
      aim.set(home.x + x, surface + height, z);
      const a = instant || !Number.isFinite(response) ? 1 : 1 - Math.exp(-response * dt);
      focus.lerp(aim, a);
      initialized = true;
      const distance =
        ludoSeatDistance(
          camera,
          radius + die * 1.18,
          die * 2.2,
          tilt,
          focus.x - home.x,
          focus.z,
          focus.y - surface
        ) * scale;
      desired.set(focus.x, focus.y + Math.sin(tilt) * distance, focus.z + Math.cos(tilt) * distance);
      aim.copy(focus);
      // Rotate the sightline, never the board or the selected token.
      aim.x += Math.tan(look.yaw) * distance * Math.cos(tilt);
      aim.y += Math.tan(look.pitch) * distance;
      if (returning < 1) {
        returning = reduced || look.active ? 1 : Math.min(1, returning + dt / 0.48);
        const progress = MathUtils.smoothstep(returning, 0, 1);
        camera.position.lerpVectors(shotPosition, desired, progress);
        target.lerpVectors(shotTarget, aim, progress);
        // Clear the pieces as the view returns from the impact.
        camera.position.y += Math.sin(progress * Math.PI) * radius * 0.22;
      } else {
        camera.position.copy(desired);
        target.copy(aim);
      }
      camera.lookAt(target);
      camera.updateMatrixWorld();
    }
  };
}
