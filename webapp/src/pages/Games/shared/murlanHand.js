import * as T from 'three';

const FAN_CROWN = 9;

// A held card retains its hand size and orientation. Only a packet
// rotates into alignment before pickup. Return true once faces can show.
export function poseMurlanPlay(anim, t, tableScale) {
  const { mesh, move, gripRotation, landingRotation, handScale } = anim;
  const release = move?.release ?? 0;
  const turn = T.MathUtils.smoothstep(t, release, move?.land ?? .89);
  if (move?.packetRotation && t < release) {
    mesh.quaternion.slerpQuaternions(gripRotation, move.packetRotation,
      T.MathUtils.smoothstep(t, 0, move.grip));
  } else {
    mesh.quaternion.slerpQuaternions(move?.packetRotation ?? gripRotation, landingRotation, turn);
  }
  mesh.scale.setScalar(T.MathUtils.lerp(handScale, tableScale, turn));
  return t >= release;
}

// Dimensionless profile shared by the touch hand and the seated 3D hands.
// Only the coordinate system and overall size differ.
export function murlanFanShape(index, count, out = {}) {
  const midpoint = (count - 1) * 0.5;
  const offset = index - midpoint;
  const edge = offset / Math.max(midpoint, 3);
  out.offset = offset;
  out.crown = 1 - edge * edge;
  out.roll = -edge * 0.087;
  return out;
}

// The same physical meshes are used in the player's hand and on the table.
// Lay out in CSS pixels, then transform the fan back into arena space.
export function fanMetrics(width, height, count, inset = 0) {
  const short = height < 525;
  const margin = Math.max(15, width * 0.036);
  const bottom = 64 + inset;
  const cardWidth = Math.min(short ? 62 : 93, width * 0.232, (height - bottom) * 0.19);
  const spacing = Math.min(
    cardWidth * 0.55,
    (width - 2 * margin - cardWidth) / Math.max(1, count - 1)
  );
  return { cardWidth, spacing, bottom, raise: short ? 13 : 23 };
}

export function createMurlanHand(
  cardW,
  cardH,
  depth,
  reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
) {
  const camToArena = new T.Matrix4(),
    turn = new T.Quaternion(),
    aim = new T.Quaternion();
  const z = new T.Vector3(0, 0, 1),
    target = new T.Vector3();
  let width = 0,
    height = 0,
    inset = 0,
    metrics = null;
  const fan = [];
  const shape = {};
  function resize(w, h, bottom = 0) {
    width = w;
    height = h;
    inset = bottom;
    metrics = null;
    // Reserve room up to the highest raised card, including the fan's
    // crown and a small gap for the rotated corners and front face.
    const layout = fanMetrics(w, h, 1, bottom);
    return Math.ceil(layout.bottom + layout.cardWidth * cardH / cardW + layout.raise + FAN_CROWN + 8);
  }
  function reset() {
    fan.length = 0;
    metrics = null;
  }
  function add(mesh, selected, deal, delay, now) {
    let item = mesh.userData.fan;
    if (!item || deal) {
      item = mesh.userData.fan = {
        selected,
        level: selected ? 1 : 0,
        at: deal ? now + delay : 0,
        source: deal ? mesh.position.clone() : null,
        last: now
      };
    }
    item.selected = selected;
    fan.push(mesh);
  }
  function update(camera, parent, now) {
    if (!width || !height || !fan.length) return;
    metrics ??= fanMetrics(width, height, fan.length, inset);
    const { cardWidth, spacing, bottom, raise } = metrics;
    camera.updateMatrixWorld();
    parent.updateWorldMatrix(true, false);
    camToArena.copy(parent.matrixWorld).invert().multiply(camera.matrixWorld);
    turn.setFromRotationMatrix(camToArena);
    const projection = camera.projectionMatrix.elements;
    const px = (2 * depth) / (height * projection[5]);
    // Keep the screen-locked fan stationary even if the table uses a shifted
    // lens (e.g. to show the public trick on a short landscape screen).
    const lensX = (depth * projection[8]) / projection[0];
    const lensY = (depth * projection[9]) / projection[5];
    const size = (cardWidth * px) / cardW;
    let settled = true;
    for (let i = 0; i < fan.length; i++) {
      const mesh = fan[i],
        item = mesh.userData.fan;
      // Keep undealt ranks private until they leave the deck.
      mesh.visible = !item.source || reduce?.matches || now >= item.at;
      if (!mesh.visible) {
        settled = false;
        continue;
      }
      const { offset, crown, roll } = murlanFanShape(i, fan.length, shape);
      const blend = reduce?.matches ? 1 : 1 - Math.exp(-Math.max(0, now - item.last) / 48);
      item.last = now;
      item.level += ((item.selected ? 1 : 0) - item.level) * blend;
      const rise = raise * item.level + FAN_CROWN * crown;
      target
        .set(
          offset * spacing * px + lensX,
          (bottom + ((cardWidth * cardH) / cardW) * 0.5 + rise - height * 0.5) * px + lensY,
          -depth
        )
        .applyMatrix4(camToArena);
      mesh.quaternion.copy(turn).multiply(aim.setFromAxisAngle(z, roll));
      mesh.scale.setScalar(size);
      if (item.source && !reduce?.matches && now < item.at + 325) {
        settled = false;
        mesh.position.lerpVectors(
          item.source,
          target,
          T.MathUtils.smoothstep(now, item.at, item.at + 325)
        );
      } else {
        item.source = null;
        mesh.position.copy(target);
      }
    }
    return settled;
  }
  return { resize, reset, add, update };
}

// A stroke adds or removes a contiguous range. Crossing the same card again
// cannot undo it, and a skipped input frame still selects intermediate cards.
export function bindHandStroke(node, read, pick, select) {
  const doc = node.ownerDocument;
  const win = doc?.defaultView;
  const capture = { capture: true };
  let stroke = null;

  function cancel() {
    if (!stroke) return;
    const { pointer } = stroke;
    stroke = null;
    if (node.hasPointerCapture?.(pointer)) node.releasePointerCapture(pointer);
  }

  function down(e) {
    if (stroke) {
      // Keep a second finger from starting an orbit during a card swipe.
      e.stopImmediatePropagation();
      return;
    }
    if (e.button !== 0 || e.isPrimary === false) return;
    const { targets, selected, turn } = read();
    const frame = {};
    const id = pick(e, targets, frame);
    if (id == null) return;
    const ids = targets.map((m) => m.userData.cardId);
    const index = ids.indexOf(id);
    if (index < 0) return;
    e.stopImmediatePropagation();
    try {
      node.setPointerCapture?.(e.pointerId);
    } catch {
      // A WebView changing focus may have lost the native touch.
      return;
    }
    stroke = {
      pointer: e.pointerId, ids, first: index, last: index, add: !selected.includes(id),
      frame, turn, x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch'
    };
    select([id], stroke.add);
  }

  function move(e) {
    if (!stroke || stroke.pointer !== e.pointerId) return;
    e.stopImmediatePropagation();
    const { targets, turn } = read();
    const { ids, first, last, add, frame } = stroke;
    if (turn !== stroke.turn || targets.length !== ids.length ||
        targets.some((card, i) => card.userData.cardId !== ids[i])) {
      cancel();
      return;
    }
    // A slight finger wobble near an exposed edge is still a single tap.
    if (stroke.touch && first === last && Math.hypot(e.clientX - stroke.x, e.clientY - stroke.y) < 5) return;
    const index = ids.indexOf(pick(e, targets, frame));
    if (index < 0 || (index >= first && index <= last)) return;
    // Only update the newly crossed cards, even after reversing direction.
    if (index < first) {
      stroke.first = index;
      select(ids.slice(index, first), add);
    } else {
      stroke.last = index;
      select(ids.slice(last + 1, index + 1), add);
    }
  }

  function end(e) {
    if (!stroke || stroke.pointer !== e.pointerId) return;
    // Coalesced touches may arrive at the last card without a move event.
    if (e.type === 'pointerup') move(e);
    e.stopImmediatePropagation();
    cancel();
  }
  const visibility = () => { if (doc.hidden) cancel(); };
  const outside = e => {
    if (e.target !== node && e.pointerId === stroke?.pointer) cancel();
  };
  const handlers = {
    pointerdown: down,
    pointermove: move,
    pointerup: end,
    pointercancel: end,
    lostpointercapture: end,
    webglcontextlost: cancel
  };
  for (const [event, fn] of Object.entries(handlers)) node.addEventListener(event, fn, capture);
  win?.addEventListener('pointerup', outside, capture);
  win?.addEventListener('pointercancel', outside, capture);
  win?.addEventListener('blur', cancel);
  win?.addEventListener('pagehide', cancel);
  doc?.addEventListener('visibilitychange', visibility);

  function dispose() {
    cancel();
    for (const [event, fn] of Object.entries(handlers)) node.removeEventListener(event, fn, capture);
    win?.removeEventListener('pointerup', outside, capture);
    win?.removeEventListener('pointercancel', outside, capture);
    win?.removeEventListener('blur', cancel);
    win?.removeEventListener('pagehide', cancel);
    doc?.removeEventListener('visibilitychange', visibility);
  }
  dispose.cancel = cancel;
  return dispose;
}
