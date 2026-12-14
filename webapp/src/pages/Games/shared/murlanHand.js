import * as T from 'three';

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
  function resize(w, h, bottom = 0) {
    width = w;
    height = h;
    inset = bottom;
    metrics = null;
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
    const px = (2 * depth) / (height * camera.projectionMatrix.elements[5]);
    const size = (cardWidth * px) / cardW;
    const midpoint = (fan.length - 1) * 0.5;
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
      const offset = i - midpoint;
      const edge = offset / Math.max(midpoint, 3);
      const blend = reduce?.matches ? 1 : 1 - Math.exp(-Math.max(0, now - item.last) / 48);
      item.last = now;
      item.level += ((item.selected ? 1 : 0) - item.level) * blend;
      const rise = raise * item.level + 9 * (1 - edge * edge);
      target
        .set(
          offset * spacing * px,
          (bottom + ((cardWidth * cardH) / cardW) * 0.5 + rise - height * 0.5) * px,
          -depth
        )
        .applyMatrix4(camToArena);
      mesh.quaternion.copy(turn).multiply(aim.setFromAxisAngle(z, -edge * 0.087));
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
  let stroke;
  function down(e) {
    if (stroke || e.button !== 0) return;
    const { targets, selected } = read();
    const id = pick(e, targets);
    if (!id) return;
    e.stopImmediatePropagation();
    node.setPointerCapture(e.pointerId);
    const ids = targets.map((m) => m.userData.cardId);
    stroke = { pointer: e.pointerId, ids, index: ids.indexOf(id), add: !selected.includes(id) };
    select([id], stroke.add);
  }
  function move(e) {
    if (!stroke || stroke.pointer !== e.pointerId) return;
    e.stopImmediatePropagation();
    const { targets } = read();
    const index = stroke.ids.indexOf(pick(e, targets));
    if (index < 0 || index === stroke.index) return;
    select(
      stroke.ids.slice(Math.min(index, stroke.index), Math.max(index, stroke.index) + 1),
      stroke.add
    );
    stroke.index = index;
  }
  function end(e) {
    if (!stroke || stroke.pointer !== e.pointerId) return;
    // Coalesced touches may arrive at the last card without a move event.
    if (e.type === 'pointerup') move(e);
    e.stopImmediatePropagation();
    stroke = null;
    if (node.hasPointerCapture(e.pointerId)) node.releasePointerCapture(e.pointerId);
  }
  const handlers = {
    pointerdown: down,
    pointermove: move,
    pointerup: end,
    pointercancel: end,
    lostpointercapture: end
  };
  for (const [event, fn] of Object.entries(handlers)) node.addEventListener(event, fn, true);
  return () => {
    for (const [event, fn] of Object.entries(handlers)) node.removeEventListener(event, fn, true);
    if (stroke && node.hasPointerCapture(stroke.pointer))
      node.releasePointerCapture(stroke.pointer);
    stroke = null;
  };
}
