import * as THREE from 'three';
import { bindBoardPointer } from '../../utils/boardPointer.mjs';
import { isCheckersTap } from '../../pages/Games/shared/checkersPresentation.js';

const SIZE = 8;
const CENTRE = (SIZE - 1) / 2;

// An imported board can have a raised rim. Sample a playable square, not
// the top of the decorative frame or the height of the loading board.
export function checkersSurfaceY(board, tile, fallback) {
  board.updateWorldMatrix(true, true);
  const y = new THREE.Box3().setFromObject(board).max.y;
  if (!Number.isFinite(y)) return fallback;
  const ray = new THREE.Raycaster(
    new THREE.Vector3(tile / 2, y + tile, -tile / 2),
    new THREE.Vector3(0, -1, 0)
  );
  return ray.intersectObject(board, true)[0]?.point.y ?? fallback;
}

// The caller supplies the legal moves for this turn, including any
// compulsory continuation. A piece with two jumps needs only one halo.
export function addCheckersHints(group, origin, moves, selected, colors) {
  const { x, y, z, tile } = origin;
  function mark({ r, c }, kind) {
    const halo = kind === 'selection' || kind === 'forced';
    const shape = halo
      ? new THREE.RingGeometry(tile * 0.37, tile * 0.47, 40)
      : new THREE.CircleGeometry(tile * 0.26, 28);
    const marker = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({
      color: colors[kind], transparent: true, opacity: 0.93, depthWrite: false
    }));
    marker.rotation.x = -Math.PI / 2;
    marker.position.set(x + (c - CENTRE) * tile, y + tile * 0.01, z + (r - CENTRE) * tile);
    marker.userData = { r, c, kind };
    group.add(marker);
  }
  if (selected) {
    mark(selected, 'selection');
    for (const move of moves) {
      if (move.from.r === selected.r && move.from.c === selected.c) {
        mark(move, move.capture ? 'capture' : 'move');
      }
    }
  } else {
    const seen = new Set();
    for (const { from, capture } of moves) {
      const key = from.r * SIZE + from.c;
      if (capture && !seen.has(key)) {
        seen.add(key);
        mark(from, 'forced');
      }
    }
  }
}

export function pickCheckerCell(event, bounds, camera, pieces, origin) {
  const { x, y, z, tile } = origin;
  if (!(tile > 0 && bounds.width > 0 && bounds.height > 0)) return null;
  const u = (event.clientX - bounds.left) / bounds.width;
  const v = (event.clientY - bounds.top) / bounds.height;
  if (!(u >= 0 && u <= 1 && v >= 0 && v <= 1)) return null;
  const caster = new THREE.Raycaster();
  camera.updateMatrixWorld();
  caster.setFromCamera(new THREE.Vector2(2 * u - 1, 1 - 2 * v), camera);

  // The rim of a raised chip can project onto the square behind it.
  // Only live pieces participate, never captured chips, props or actors.
  pieces.updateWorldMatrix(true, true);
  let object = caster.intersectObjects(pieces.children, true)[0]?.object;
  while (object && object.parent !== pieces) object = object.parent;
  if (object) {
    const { r, c } = object.userData;
    return { r, c };
  }

  const point = caster.ray.intersectPlane(
    new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), new THREE.Vector3()
  );
  if (!point) return null;
  const r = Math.floor((point.z - z) / tile + SIZE / 2);
  const c = Math.floor((point.x - x) / tile + SIZE / 2);
  return r >= 0 && r < SIZE && c >= 0 && c < SIZE ? { r, c } : null;
}

export function bindCheckersPointer(canvas, { activeBoard, surface, view, look, tap }) {
  let press;
  let eligible = false;
  return bindBoardPointer(canvas, {
    start(event) {
      const x = event.clientX, y = event.clientY;
      press = {
        x, y, lastX: x, lastY: y, at: performance.now(),
        board: activeBoard(), surface: surface(), view: view()
      };
    },
    move(event) {
      press.lookDragged = true;
      if (press.view !== '3d' || view() !== '3d') return;
      look(event.clientX - press.lastX, event.clientY - press.lastY);
      press.lastX = event.clientX;
      press.lastY = event.clientY;
    },
    end(event) {
      // The shared gesture handler calls end before tap. A press during a
      // move or on a prior snapshot must never play on the newly loaded board.
      eligible = Boolean(event && press.board && press.board === activeBoard() &&
        press.surface === surface() && press.view === view() && isCheckersTap(press, {
          x: event.clientX, y: event.clientY, at: performance.now()
        }));
      press = null;
    },
    tap(event) {
      if (eligible) tap(event);
    }
  });
}
