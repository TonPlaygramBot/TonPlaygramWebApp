import React, { useEffect, useRef, useState } from 'react';
import * as T from 'three';
import { createSnakeDie, getDiceOrientationQuaternion } from '../../components/SnakeBoard3D.jsx';
import { createRoyalDiceMotion } from '../../utils/royalDiceMotion.ts';
import { buildBoard } from './board.js';
import { createArena } from './arena.js';
import { BED, DICE, FINISHES } from './layout.mjs';
import { BOARD_SCALE, fitCamera, pickPoint } from './perspective.mjs';

export const ROLL_TIME = 900,
  MOVE_TIME = 320;
function setup(host, props) {
  const { seat, finish, dice, opponent, localRival } = props.current;
  const low = navigator.deviceMemory <= 4 || navigator.hardwareConcurrency <= 4;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(60, 1, 0.025, 50);
  scene.background = new T.Color('#0c1725');
  const renderer = new T.WebGLRenderer({ antialias: !low, alpha: false });
  renderer.setPixelRatio(Math.min(low ? 1.45 : 2, window.devicePixelRatio || 1));
  const canvas = renderer.domElement;
  host.appendChild(canvas);
  const key = new T.DirectionalLight(0xffefd4, 1.45),
    rim = new T.DirectionalLight(0xc5e5ff, 0.6);
  key.position.set(2, 5, 2.5);
  rim.position.set(-2, 1.5, -3);
  scene.add(key, rim, new T.HemisphereLight(0xfff7ee, 0x978774, 0.92));
  const playfield = new T.Group();
  playfield.scale.setScalar(BOARD_SCALE);
  scene.add(playfield);
  const gaze = new T.Vector3();
  const board = buildBoard(playfield, seat, finish, low);
  const pair = [0, 1].map(() => {
    const die = createSnakeDie(DICE[dice], { compact: true });
    die.scale.setScalar(0.039 / die.userData.gripHalfExtent);
    playfield.add(die);
    return die;
  });
  const palette = FINISHES[finish];
  // Keep shader setup and the pack-cache lookup out of the same task.
  // A discarded React mount must not claim a high-detail opponent.
  let painted;
  const firstPaint = new Promise((resolve) => { painted = resolve; });
  const arena = createArena(scene, {
    firstPaint,
    camera,
    renderer,
    low,
    playerSeat: seat,
    opponentName: opponent,
    localRival,
    tableColor: palette.felt,
    chairColor: palette.chair
  });
  let angle;
  function fit() {
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    angle = props.current.angle;
    fitCamera(camera, w, h, angle);
  }
  const observer = new ResizeObserver(fit);
  observer.observe(host);
  fit();
  const ray = new T.Raycaster();
  function pick(event) {
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2(
        (2 * (event.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (event.clientY - rect.top)) / rect.height
      ),
      camera
    );
    return pickPoint(ray, seat, props.current.game);
  }
  let pointer = null;
  canvas.onpointerdown = (e) => {
    if (pointer || e.button !== 0) return;
    pointer = { id: e.pointerId, p: pick(e), game: props.current.game };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onlostpointercapture = canvas.onpointercancel = (e) => {
    if (e.pointerId === pointer?.id) pointer = null;
  };
  canvas.onpointerup = (e) => {
    if (e.pointerId !== pointer?.id) return;
    const { p, game } = pointer;
    pointer = null;
    const to = pick(e);
    if (to != null && game === props.current.game) props.current.onPoint(to, p === to ? null : p);
  };
  let previous,
    guide,
    selected,
    hints,
    frame,
    prevTick = 0,
    started,
    action = 'idle',
    actor,
    target,
    motions = [];
  function tick(now) {
    frame = requestAnimationFrame(tick);
    const { game, choices, selection, showHints } = props.current;
    if (
      previous === game &&
      action === 'idle' &&
      guide === choices &&
      selected === selection &&
      angle === props.current.angle &&
      now - prevTick < 1000 / (low ? 22 : 30) - 1
    )
      return;
    if (angle !== props.current.angle) fit();
    if (game !== previous) {
      // A tab may have been backgrounded during the roll. A newer snapshot
      // must not strand either die in mid-air.
      if (action === 'roll') motions.forEach((m) => m?.update(started + ROLL_TIME));
      started = now;
      const changed = previous && game.phase !== 'opening' && !reduced.matches;
      action = changed ? (game.lastMove ? 'move' : 'roll') : 'idle';
      actor = previous?.turn ?? game.turn;
      target = board.setGame(game, changed ? previous : null);
      if (!game.lastMove || !previous) {
        const side = (game.passed ?? game.turn) === seat ? 1 : -1;
        motions = pair.map((die, i) => {
          const val = game.dice[i] ?? [5, 3][i],
            end = new T.Vector3(side * (0.22 + 0.13 * i), BED + 0.039, 0.012 * (i ? 1 : -1));
          if (action !== 'roll') {
            die.userData.setValue(val);
            die.position.copy(end);
            return null;
          }
          const start = new T.Vector3(side * (0.19 + i * 0.086), 0.16, side * 0.52);
          return createRoyalDiceMotion(die, start, end, {
            startedAt: now,
            duration: ROLL_TIME,
            height: 0.124,
            target: getDiceOrientationQuaternion(val)
          });
        });
        if (action === 'roll') target = pair[0].position;
      }
      previous = game;
      guide = null;
    }
    if (guide !== choices || selected !== selection || hints !== showHints) {
      board.guide(game, choices, selection, showHints);
      guide = choices;
      selected = selection;
      hints = showHints;
    }
    if (action === 'roll') {
      motions.forEach((m) => m?.update(now));
      if (now - started >= ROLL_TIME) action = 'idle';
    } else if (action === 'move') {
      const t = Math.min(1, (now - started) / MOVE_TIME);
      board.animate(t);
      if (t === 1) action = 'idle';
    }
    arena.update(
      (now - prevTick) / 1000,
      action === 'idle' ? game.turn : actor,
      action,
      action === 'idle' || !target ? null : gaze.copy(target).multiplyScalar(BOARD_SCALE)
    );
    renderer.render(scene, camera);
    if (painted) {
      painted();
      painted = null;
    }
    prevTick = now;
  }
  frame = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    canvas.onpointerdown =
      canvas.onpointerup =
      canvas.onpointercancel =
      canvas.onlostpointercapture =
        null;
    arena.dispose();
    painted?.();
    board.dispose();
    const resources = new Set();
    pair.forEach((die) =>
      die.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
        if (o.geometry) resources.add(o.geometry);
        if (o.material) resources.add(o.material);
      })
    );
    resources.forEach((r) => r.dispose());
    renderer.dispose();
    canvas.remove();
  };
}
export default function Table(props) {
  const host = useRef(null),
    data = useRef(props);
  data.current = props;
  const [failed, setFailed] = useState(false),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    try {
      return setup(host.current, data);
    } catch (error) {
      console.error('Backgammon scene', error);
      host.current.replaceChildren();
      setFailed(true);
    }
  }, [props.seat, props.finish, props.dice, props.opponent, props.localRival, retry]);
  return (
    <div className="bgm-table" ref={host}>
      {failed && (
        <div className="bgm-error">
          Cannot open the 3D table.{' '}
          <button
            onClick={() => {
              setFailed(false);
              setRetry((i) => i + 1);
            }}
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
