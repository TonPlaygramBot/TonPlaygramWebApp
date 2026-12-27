import { MathUtils, PerspectiveCamera, Vector3, type Object3D, type Vector2 } from 'three';

type Look = { yaw: number; pitch: number; active: boolean };
const finite = (p?: Vector3 | null): p is Vector3 =>
  !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);
const clamp = MathUtils.clamp;
// Match the current Snake & Ladder fixed-lens seated view.
const SNAKE_STYLE_SEAT_LIFT = 0.18;
// Reserve the full rail fit for explicit zoom and the fallback camera.
const RAIL_FIT_HALF_ANGLE = MathUtils.degToRad(34);

/** After a direct mesh miss, allow a 44 CSS-pixel touch target for the
 * nearest legal piece or die. The pointer is the raycaster's canvas NDC. */
export function nearestLudoTouch<T extends Object3D>(
  pieces: T[], camera: PerspectiveCamera, pointer: Vector2,
  viewport: { width: number; height: number }
): T | null {
  const { width, height } = viewport;
  if (!(width > 0 && height > 0)) return null;
  let nearest: T | null = null;
  let best = 22 * 22;
  const point = new Vector3();
  for (const piece of pieces) {
    let ancestor: Object3D | null = piece;
    while (ancestor && ancestor.visible) ancestor = ancestor.parent;
    if (ancestor) continue;
    piece.getWorldPosition(point).project(camera);
    if (Math.abs(point.x) > 1 || Math.abs(point.y) > 1 || Math.abs(point.z) > 1) continue;
    const dx = (point.x - pointer.x) * width / 2;
    const dy = (point.y - pointer.y) * height / 2;
    const distance = dx * dx + dy * dy;
    if (distance < best) {
      nearest = piece;
      best = distance;
    }
  }
  return nearest;
}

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
  // configureDiceAnchors places the die and resting tokens outside the square
  // playfield. Transform these points when the table changes, never per token
  // per frame. Keep the die reference for the current roll and pinch zoom.
  const rails: Vector3[] = [];
  const live = new Vector3();
  let choices: Object3D[] = [];
  let choiceFov: number | undefined;
  let dice: Object3D | null = null;
  let margin = die;
  let zoomFloor = 0.68;
  function setRails(object: Object3D, stops: Vector3[], pads: Vector3[][]) {
    rails.length = 0;
    choiceFov = undefined;
    zoomFloor = 0.68;
    const group = object?.parent;
    dice = group ? object : null;
    if (!group) return;
    group.updateWorldMatrix(true, false);
    group.getWorldScale(live);
    margin = (Math.max(Math.abs(live.x), Math.abs(live.y), Math.abs(live.z)) * die * Math.sqrt(3)) / 2;
    for (const point of [...stops, ...pads.flat()]) {
      if (finite(point)) rails.push(point.clone().applyMatrix4(group.matrixWorld));
    }
  }
  const shotOffset = new Vector3();
  const homeNear = camera.near;
  const homeFov = camera.fov;
  // Snapshot the last normally rendered seated pose. Manual yaw must not run
  // the rail-fit solver: that solver changes distance/FOV with look.active.
  const yawPosition = new Vector3(), yawTarget = new Vector3();
  const yawDirection = new Vector3(), yawAxis = new Vector3(0, 1, 0);
  let yawFov = homeFov, yawNear = homeNear, yawZoom = camera.zoom;
  let yawSeatValid = false, yawLocked = false, yawPlayerEye = false;
  let autoYaw = 0;
  let railFov = homeFov;
  const autoDirection = new Vector3(), baseDirection = new Vector3();
  let eyesActive = false;
  const setEyeView = (enable: boolean, seatedFov?: number) => {
    eyesActive = enable;
    const compact = 1 - MathUtils.smoothstep(camera.aspect, 0.5, 1.14);
    const fov = seatedFov ?? (enable ? Math.max(railFov, MathUtils.lerp(homeFov, 116, compact)) : homeFov);
    const near = homeNear;
    if (fov !== camera.fov || near !== camera.near) {
      camera.fov = fov;
      camera.near = near;
      camera.updateProjectionMatrix();
    }
  };
  // A legal move can be at the very end of either arm of the Ludo track.
  // Measure only the highlighted pieces in the neutral seat's camera space.
  // Cache the angle through idle breathing and restore the lens on selection.
  function selectionFov() {
    if (!choices.length) return homeFov;
    if (choiceFov !== undefined) return choiceFov;
    let required = homeFov;
    for (const piece of choices) {
      piece.getWorldPosition(live).applyMatrix4(camera.matrixWorldInverse);
      if (!finite(live) || live.z >= -camera.near) continue;
      const span = (Math.abs(live.x) + margin) * camera.zoom / (-live.z * camera.aspect * 0.94);
      required = Math.max(required, 2 * MathUtils.radToDeg(Math.atan(span)));
    }
    choiceFov = Math.min(required, 125);
    return choiceFov;
  }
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
  function takeControl() {
    blocked = true;
    restoreNear();
  }
  function interrupt() {
    takeControl();
    inShot = false;
    returning = 1;
    yawSeatValid = false;
    yawLocked = false;
    autoYaw = 0;
    setEyeView(false);
  }
  function drawYawPose(yaw: number) {
    eyesActive = yawPlayerEye;
    if (camera.fov !== yawFov || camera.near !== yawNear || camera.zoom !== yawZoom) {
      camera.fov = yawFov;
      camera.near = yawNear;
      camera.zoom = yawZoom;
      camera.updateProjectionMatrix();
    }
    camera.position.copy(yawPosition);
    yawDirection.subVectors(yawTarget, yawPosition).applyAxisAngle(yawAxis, -yaw);
    target.copy(yawPosition).add(yawDirection);
    camera.lookAt(target);
    camera.updateMatrixWorld();
  }
  return {
    setRails,
    setChoices(pieces: Object3D[]) {
      if (!choices.length && !pieces.length) return;
      choices = pieces;
      choiceFov = undefined;
      if (!yawLocked) {
        yawSeatValid = false;
        autoYaw = 0;
      }
    },
    resize(aspect: number) {
      if (!(aspect > 0) || !Number.isFinite(aspect)) return;
      const required = 2 * MathUtils.radToDeg(Math.atan(Math.tan(RAIL_FIT_HALF_ANGLE) / aspect));
      const nextFov = clamp(required, homeFov, 125);
      if (camera.aspect === aspect && nextFov === railFov) return;
      camera.aspect = aspect;
      railFov = nextFov;
      choiceFov = undefined;
      // Rebuild the fixed yaw anchor on the new viewport. A saved portrait
      // projection must not leak into landscape during a side player's roll.
      yawSeatValid = yawLocked = false;
      autoYaw = 0;
      camera.updateProjectionMatrix();
    },
    /** Called only after the normal seated camera has rendered its pose. */
    rememberSeatedPose() {
      if (yawLocked || autoYaw !== 0 || inShot || returning < 1 ||
          !finite(camera.position) || !finite(target) ||
          camera.position.distanceToSquared(target) < 1e-10) return;
      yawPosition.copy(camera.position);
      yawTarget.copy(target);
      yawFov = camera.fov;
      yawNear = camera.near;
      yawZoom = camera.zoom;
      yawPlayerEye = eyesActive;
      yawSeatValid = true;
    },
    /** Automatic action tracking uses the same fixed seat and rotates yaw
     * only. Existing authored cinematic shots remain separate. */
    automaticYaw(point: Vector3 | null, seconds: number, reduced: boolean, limit: number) {
      if (!yawSeatValid || inShot || returning < 1 || yawLocked ||
          !Number.isFinite(limit) || limit < 0) return false;
      let desiredYaw = 0;
      if (finite(point) && !reduced) {
        baseDirection.subVectors(yawTarget, yawPosition);
        autoDirection.subVectors(point, yawPosition);
        if (baseDirection.x * baseDirection.x + baseDirection.z * baseDirection.z > 1e-10 &&
            autoDirection.x * autoDirection.x + autoDirection.z * autoDirection.z > 1e-10) {
          desiredYaw = clamp(Math.atan2(
            baseDirection.x * autoDirection.z - baseDirection.z * autoDirection.x,
            baseDirection.x * autoDirection.x + baseDirection.z * autoDirection.z
          ), -limit, limit);
        }
      }
      if (!point && autoYaw === 0) return false;
      autoYaw = reduced ? 0 : MathUtils.lerp(autoYaw, desiredYaw, 1 - Math.exp(-5 * clamp(seconds, 0, 0.1)));
      if (Math.abs(autoYaw) < 1e-4 && desiredYaw === 0) autoYaw = 0;
      drawYawPose(autoYaw);
      return true;
    },
    /** Hold the original eye point and lens through the entire drag and
     * auto-recenter. Rotate a direction, not an orbit radius or fit target. */
    manualYaw(look: Look) {
      if (!yawSeatValid || !Number.isFinite(look.yaw)) return false;
      if (!look.active && look.yaw === 0 && !yawLocked) return false;
      yawLocked = true;
      autoYaw = 0;
      blocked = true;
      inShot = false;
      returning = 1;
      drawYawPose(look.yaw);
      if (!look.active && look.yaw === 0) yawLocked = false;
      return true;
    },
    isPlayerEye: () => eyesActive && returning >= 1,
    /** The original fixed lens, with the raised seated angle used by Snake.
     * Keep the modern fit for explicit pinch, unavailable eye and shot return. */
    morning(eye: Vector3 | null, turnTarget: Vector3, look: Look) {
      if (!finite(eye) || !finite(turnTarget) || inShot || returning < 1 ||
          Math.abs(scale - 1) > 1e-6) return false;
      const reach = desired.subVectors(turnTarget, eye);
      reach.y -= SNAKE_STYLE_SEAT_LIFT;
      if (reach.lengthSq() < 1e-6) return false;
      aim.copy(turnTarget);
      aim.x -= reach.z * Math.tan(look.yaw);
      aim.z += reach.x * Math.tan(look.yaw);
      aim.y += reach.length() * Math.tan(look.pitch);
      camera.position.copy(eye);
      camera.position.y += SNAKE_STYLE_SEAT_LIFT;
      camera.lookAt(aim);
      camera.updateMatrixWorld();
      setEyeView(true, selectionFov());
      // Keep the seated lens fixed. A rolling or remote die may leave the
      // current sightline; it must not force the whole table to zoom out.
      // Explicit pinch and overhead still use the rail-fit solver.
      target.copy(aim);
      focus.copy(turnTarget);
      initialized = false;
      return true;
    },
    /** The overhead orbit is fixed at yaw zero. Keep the bottom row above
     * the local avatar at 86% height, including on a landscape phone. */
    overheadFit(polar: number) {
      let width = radius, front = radius, back = radius;
      for (const point of rails) {
        width = Math.max(width, Math.abs(point.x) + margin);
        front = Math.max(front, point.z + margin);
        back = Math.max(back, -point.z + margin);
      }
      const height = die * 2.2;
      const vertical = Math.tan(MathUtils.degToRad(camera.fov / 2)) / camera.zoom;
      const horizontal = vertical * Math.max(0.05, camera.aspect);
      const sin = Math.sin(polar), cos = Math.cos(polar);
      const bottom = 0.52, top = 0.9;
      // Solve for the visible span at the nearest face. Keep a centered
      // board in portrait, shifting up only when the bottom lane needs it.
      const depth = Math.max(
        camera.near + 0.02,
        width / (horizontal * 0.97),
        ((front + back) * cos + height * sin) / (vertical * (top + bottom)),
        (back * cos + height * sin) / (vertical * top)
      );
      const targetZ = Math.max(0, front - depth * vertical * bottom / cos);
      return { targetZ, minimum: depth + height * cos + (front - targetZ) * sin };
    },
    interrupt,
    takeControl,
    center() {
      interrupt();
      scale = 1;
    },
    zoom(factor: number) {
      if (!(factor > 0) || !Number.isFinite(factor)) return;
      // Explicit pinch remains separate from one-finger yaw.
      yawSeatValid = false;
      yawLocked = false;
      autoYaw = 0;
      // A pinch during a shot takes control without teleporting to the seat.
      takeControl();
      // Reverse a pinch immediately, even if the previous move hit a rail.
      const from = factor > 1 ? Math.max(scale, zoomFloor) : scale;
      scale = clamp(from * factor, 0.68, 1.34);
    },
    transition(ms: number) {
      response = ms > 0 ? 5 / (ms / 1000) : Infinity;
    },
    /** The authored close-up is already a camera pose. Reapplying orbit
     * limits here would push impact shots behind a player or into the table. */
    shot(active: boolean, reduced: boolean, gesture: boolean) {
      if (!active) blocked = false;
      else if (gesture) blocked = true;
      if (!active || blocked || reduced || gesture) return false;
      inShot = true;
      autoYaw = 0;
      if (eyesActive) setEyeView(false);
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
      reduced: boolean,
      playerEye = false,
      localSeatInset = 0
    ) {
      const dt = clamp(seconds, 0, 0.1);
      if (inShot) {
        shotPosition.copy(camera.position);
        shotTarget.copy(target);
        returning = 0;
        inShot = false;
        restoreNear();
      }
      // Default Ludo POV uses the actual local eyes; stay in the fit solver
      // to keep the board, home lanes and projected die reachable.
      setEyeView(playerEye && finite(eye));
      // Follow the local seat height without inheriting hand/throw jitter.
      // Moving the seat inward must not tilt the familiar player view down.
      const seatInset = eyesActive ? clamp(localSeatInset, 0, 0.07) : 0;
      const elevation = finite(eye)
        ? Math.atan2(eye.y - surface, Math.max(0.01, eye.z + seatInset - home.z))
        : 0.78;
      const portrait = clamp((1.1 - camera.aspect) / 0.65, 0, 1);
      // The front brim of a seated avatar can cover the die in a wide,
      // shallow view, especially when pinching back from the rail.
      const seatTilt = 0.64 + portrait * 0.2;
      // Use the player's lower sightline at the normal wide seat. Reintroduce
      // the brim clearance gradually at the ends of the pinch range.
      const wideSeatTilt = MathUtils.lerp(
        0.67, 0.75, MathUtils.smoothstep(Math.abs(scale - 1), 0, 0.30)
      );
      const playerTilt = rails.length && camera.aspect > 1
        ? Math.max(wideSeatTilt, seatTilt)
        : seatTilt;
      const minTilt = playerTilt + (rails.length ? Math.max(0, scale - 1) * 0.36 : 0);
      const nextTilt = eyesActive
        ? clamp(elevation, 0.36, 0.76)
        : reduced ? minTilt : clamp(elevation, minTilt, 0.98);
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
      let distance = ludoSeatDistance(
        camera,
        radius + die * 1.18,
        die * 2.2,
        tilt,
        focus.x - home.x,
        focus.z,
        focus.y - surface
      );
      const sin = Math.sin(tilt),
        cos = Math.cos(tilt);
      // Keep the authored player-eye sightline, but use a little of the
      // spare framing at the normal seat. Don't add it to a pinch or pan.
      const closerSeat = eyesActive && rails.length > 0 && !look.active && returning >= 1
        ? 0.105 * (1 - MathUtils.smoothstep(Math.abs(scale - 1), 0, 0.10))
        : 0;
      if (rails.length) {
        const vertical = Math.tan(MathUtils.degToRad(camera.fov / 2)) / camera.zoom;
        const horizontal = vertical * Math.max(0.05, camera.aspect);
        // The outer lanes form a cross, not a square. A bounding square here
        // would zoom out for empty corners and shrink the four home rows.
        const above = surface + die * 2.2 - focus.y,
          below = focus.y - surface;
        // Restore the original seat framing at the standard portrait zoom.
        // Keep the extra roll clearance only as the player pinches toward the
        // rail or uses a short/wide viewport.
        const localReserve = Math.max(
          MathUtils.smoothstep(camera.aspect, 0.55, 1.05),
          1 - MathUtils.smoothstep(scale, 0.68, 1)
        );
        const localMinimum = MathUtils.lerp(0.92, 0.52, localReserve);
        const localFrame = MathUtils.lerp(0.78, 0.48, localReserve);
        let minimum = 0;
        for (const point of rails) {
          const z = point.z - focus.z;
          const nearest = z + margin,
            farthest = z - margin;
          // At full pinch the active die still needs tap clearance and the
          // other lanes can use the margins, without losing selectable pieces.
          const right = (Math.abs(point.x - focus.x) + margin) / horizontal;
          const bottom = (nearest * sin + below * cos) / vertical;
          const top = (above * cos - farthest * sin) / vertical;
          const nearTop = nearest * cos + above * sin;
          const nearBottom = nearest * cos - below * sin;
          const farTop = farthest * cos + above * sin;
          // Leave the local roll and home pieces above the fixed avatar.
          // Side and far rows can use the rest of the window.
          const local = point.z > home.z + radius;
          minimum = Math.max(
            minimum,
            nearTop + right / 0.985,
            nearBottom + bottom / (local ? localMinimum : 0.92),
            farTop + top / 0.92
          );
          distance = Math.max(
            distance,
            nearTop + right / 0.94,
            nearBottom + bottom / (local ? localFrame : 0.78),
            farTop + top / 0.78
          );
        }
        if (dice?.parent && (scale < 1 || closerSeat > 0)) {
          // Users can inspect a detail without losing the only roll target.
          // Fit a sphere around the rotating die against each frustum plane.
          dice.getWorldPosition(live).sub(focus);
          const back = live.y * sin + live.z * cos;
          const x = horizontal * 0.94,
            y = vertical * 0.78;
          const dieDistance =
            back +
            Math.max(
              (Math.abs(live.x) + margin * Math.hypot(1, x)) / x,
              (Math.abs(live.y * cos - live.z * sin) + margin * Math.hypot(1, y)) / y,
              camera.near + margin
            );
          // Never chase airborne dice outside the normal seat envelope.
          if (Number.isFinite(dieDistance)) minimum = Math.max(minimum, dieDistance);
        }
        zoomFloor = clamp(minimum / distance, 0.68, 1);
      }
      if (eyesActive && finite(eye)) {
        // Do not push the lens forward into the player's own face.
        distance = Math.max(distance, eye.distanceTo(focus));
      }
      const normalDistance = distance * Math.max(zoomFloor, scale);
      // Reuse the rail solver (including the live die) as the hard limit.
      // Reducing reach on the existing axis keeps the same viewing angle.
      if (closerSeat > 0 && finite(eye)) {
        distance = Math.min(normalDistance, Math.max(
          Math.max(
            distance * zoomFloor,
            distance * (scale - closerSeat) -
              seatInset * 0.72 * (closerSeat / 0.105)
          ),
          eye.distanceTo(focus)
        ));
      } else {
        distance = normalDistance;
      }
      let lookWeight = 1;
      if (returning < 1) {
        returning = reduced ? 1 : Math.min(1, returning + dt / 0.48);
        const progress = MathUtils.smoothstep(returning, 0, 1);
        target.lerpVectors(shotTarget, focus, progress);
        lookWeight = progress;
        // A straight lerp from the opposite side can cross the look-at axis,
        // spinning the whole board by 180° in one frame. Arc around the action
        // along the shortest yaw instead, with the same eased end points.
        shotOffset.subVectors(shotPosition, shotTarget);
        const from = Math.atan2(shotOffset.x, shotOffset.z);
        const yaw = from * (1 - progress);
        const reach = MathUtils.lerp(
          Math.hypot(shotOffset.x, shotOffset.z),
          distance * cos,
          progress
        );
        camera.position
          .set(
            Math.sin(yaw) * reach,
            MathUtils.lerp(shotOffset.y, distance * sin, progress),
            Math.cos(yaw) * reach
          )
          .add(target);
        // Clear the pieces as the view returns from the impact.
        camera.position.y += Math.sin(progress * Math.PI) * radius * 0.22;
      } else {
        camera.position.set(focus.x, focus.y + sin * distance, focus.z + cos * distance);
        target.copy(focus);
      }
      // Turn the sightline in camera space after computing the return arc.
      // Dragging across center during a reverse shot must not switch which
      // side of the table the camera passes on.
      if (look.yaw || look.pitch) {
        const horizontal = Math.tan(look.yaw) * lookWeight;
        const vertical = Math.tan(look.pitch) * lookWeight * camera.position.distanceTo(target);
        const dx = camera.position.x - target.x;
        target.x += horizontal * (camera.position.z - target.z);
        target.z -= horizontal * dx;
        target.y += vertical;
      }
      camera.lookAt(target);
      camera.updateMatrixWorld();
    }
  };
}
