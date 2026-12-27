import React, { useEffect, useRef, useState } from 'react';
import * as T from 'three';
import { createSnakeDie } from '../../components/SnakeBoard3D.jsx';
import { bindDiceBoardGestures, recenterDiceBoardYaw } from '../../utils/diceBoardGestures.mjs';
import { createLudoSeatCamera, ludoSeatDistance } from '../../utils/ludoSeatCamera.ts';
import { discardSnakeDetailedModel } from '../snake/detailedOpponent.mjs';
import { buildBoard, tilePosition } from './board.js';
import { createArena, DIE_HALF } from './arena.js';

function mount(host, props, cleanup) {
  const { seat } = props.current;
  const low =
    navigator.deviceMemory <= 4 || navigator.hardwareConcurrency <= 4 || navigator.connection?.saveData;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const renderer = new T.WebGLRenderer({ antialias: !low, alpha: false });
  const canvas = renderer.domElement;
  cleanup.push(() => {
    renderer.dispose();
    canvas.remove();
  });
  Object.assign(canvas.style, {
    position: 'absolute',
    inset: '0',
    width: '100%',
    height: '100%',
    touchAction: 'none'
  });
  canvas.setAttribute('aria-label', 'OLIGARCHS · Prek pronën për detaje');
  host.appendChild(canvas);
  renderer.setPixelRatio(Math.min(low ? 1.45 : 2, window.devicePixelRatio || 1));

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(41, 1, 0.025, 50);
  const key = new T.DirectionalLight(0xffefd4, 1.65);
  const rim = new T.DirectionalLight(0xcbe1ff, 0.77);
  key.position.set(2.25, 5, 3);
  rim.position.set(-2, 1.9, -3);
  scene.add(key, rim, new T.HemisphereLight(0xfff9f1, 0x94836f, 1));
  const board = buildBoard(scene, { seat, low });
  cleanup.push(() => board.dispose());
  const die = createSnakeDie({ body: '#fff5d9', pip: '#151311', rim: '#dfa553' }, { compact: true });
  die.scale.setScalar(DIE_HALF / die.userData.gripHalfExtent);
  scene.add(die);
  cleanup.push(() => {
    die.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
    });
    discardSnakeDetailedModel(die);
  });
  const arena = createArena(scene, { seat, low, renderer, camera, die });
  cleanup.push(() => arena.dispose());

  const center = new T.Vector3(0, 0.055, 0);
  const raisedEye = new T.Vector3(0, 1.65, 1.22);
  const lens = createLudoSeatCamera(camera, new T.Vector3(), 0.69, DIE_HALF);
  const look = { yaw: 0, pitch: 0, active: false };
  let scale = 1,
    view;
  function frameCamera(dt) {
    if (!look.active) {
      look.yaw = recenterDiceBoardYaw(look.yaw, dt);
      look.pitch = recenterDiceBoardYaw(look.pitch, dt);
    }
    if (view === 0) {
      lens.update(raisedEye, center, null, 0, look, dt, reduced.matches);
      return;
    }
    const overhead = view === 1;
    // Look between the two nearest chairs, keeping the seated players in shot.
    const tilt = overhead ? Math.PI * 0.495 : 0.76 + look.pitch;
    const yaw = overhead ? 0 : Math.PI / 4 + look.yaw;
    const distance = ludoSeatDistance(camera, overhead ? 0.7 : 1.02, 0.14, tilt, 0, 0, center.y) * scale;
    const back = Math.cos(tilt) * distance;
    camera.position.set(
      Math.sin(yaw) * back,
      center.y + Math.sin(tilt) * distance,
      Math.cos(yaw) * back
    );
    camera.lookAt(center);
    camera.updateMatrixWorld();
  }
  const ray = new T.Raycaster(),
    pointer = new T.Vector2();
  const input = bindDiceBoardGestures(canvas, {
    overhead: () => props.current.view === 1,
    seatedZoom: true,
    tapContext: () => props.current.game,
    tap(event) {
      const rect = canvas.getBoundingClientRect();
      pointer.set(
        (2 * (event.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (event.clientY - rect.top)) / rect.height
      );
      ray.setFromCamera(pointer, camera);
      const tile = board.pick(ray);
      if (tile != null) props.current.onTile(tile);
    },
    look(dx, dy) {
      look.active = true;
      look.yaw = T.MathUtils.clamp(look.yaw - dx * 0.004, -0.82, 0.82);
      look.pitch = T.MathUtils.clamp(look.pitch + dy * 0.0035, -0.17, 0.35);
    },
    endLook() {
      look.active = false;
    },
    zoom(factor) {
      if (view === 0) lens.zoom(factor);
      else scale = T.MathUtils.clamp(scale * factor, 0.68, 1.38);
    }
  });
  cleanup.push(() => input.dispose());
  function resize() {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    input.cancel();
    renderer.setSize(w, h, false);
    lens.resize(w / h);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  cleanup.push(() => observer.disconnect());
  resize();

  let id,
    last = 0,
    previous,
    choice,
    target;
  function tick(now) {
    id = requestAnimationFrame(tick);
    if (document.hidden || !canvas.width || !canvas.height || renderer.getContext().isContextLost())
      return;
    const { game, selected, names } = props.current;
    if (view !== props.current.view) {
      input.cancel();
      view = props.current.view;
      lens.center();
      look.yaw = look.pitch = 0;
      scale = 1;
    } else if (
      previous === game &&
      choice === selected &&
      !arena.rolling &&
      !look.active &&
      now - last < 1000 / (low ? 20 : 30) - 1
    )
      return;
    const dt = T.MathUtils.clamp((now - last) / 1000, 0, 0.1);
    if (previous !== game || choice !== selected) {
      previous = game;
      choice = selected;
      target = tilePosition(selected ?? game.players[game.turn].pos, seat);
    }
    frameCamera(dt);
    board.update(game, selected, now);
    arena.update(now, dt, game, target, names, reduced.matches);
    renderer.render(scene, camera);
    last = now;
  }
  id = requestAnimationFrame(tick);
  cleanup.push(() => cancelAnimationFrame(id));
}

export default function Table(props) {
  const host = useRef(null),
    data = useRef(props);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  data.current = props;
  useEffect(() => {
    const cleanup = [];
    const dispose = () => {
      while (cleanup.length) cleanup.pop()();
    };
    try {
      mount(host.current, data, cleanup);
      return dispose;
    } catch (error) {
      dispose();
      console.error('Oligarchs table', error);
      setFailed(true);
    }
  }, [props.seat, retry]);
  return (
    <div
      className="olg-table"
      style={{ position: 'relative', width: '100%', height: '100%', minHeight: 0, overflow: 'hidden' }}
      ref={host}
    >
      {failed && (
        <div role="alert">
          Tavolina 3D nuk u hap.{' '}
          <button
            onClick={() => {
              setFailed(false);
              setRetry((i) => i + 1);
            }}
          >
            Provo sërish
          </button>
        </div>
      )}
    </div>
  );
}
