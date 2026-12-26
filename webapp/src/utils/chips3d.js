import * as THREE from 'three';
import { applySRGBColorSpace } from './colorSpace.js';

const DENOMINATIONS = [
  { value: 1, color: '#f2b21a' },
  { value: 2, color: '#f97316' },
  { value: 5, color: '#d54a3a' },
  { value: 10, color: '#2196f3' },
  { value: 20, color: '#4caf50' },
  { value: 50, color: '#3a3331' },
  { value: 100, color: '#6366f1' },
  { value: 200, color: '#7b4abd' },
  { value: 500, color: '#a3362e' },
  { value: 1000, color: '#1fb3d6' }
];

// Accelerate under the fingers. The chip must still be moving at release.
export function chipCarryProgress(age, pickup, release) {
  const t = THREE.MathUtils.clamp((age - pickup) / (release - pickup), 0, 1);
  return t * t;
}

// A synchronized transfer remains on the rail until contact, follows the
// wrist towards release, and only then slides towards the pot.
export function sampleContactChip(chip, now, height) {
  const { startedAt, pickup, release, settle } = chip.contactTiming;
  const age = Math.max(0, now - startedAt);
  if (age <= pickup) {
    chip.mesh.position.copy(chip.start);
  } else if (age < release) {
    const u = chipCarryProgress(age, pickup, release);
    chip.mesh.position.lerpVectors(chip.start, chip.mid, u);
    if (chip.gatherOffset) {
      const carry = release - pickup;
      const gather = THREE.MathUtils.smoothstep(age, pickup, pickup + carry * .28) * (1 - u);
      const lift = THREE.MathUtils.smoothstep(age, pickup, pickup + carry * .12) * (1 - u);
      chip.mesh.position.x += chip.gatherOffset.x * gather;
      chip.mesh.position.y += chip.gatherOffset.y * lift;
      chip.mesh.position.z += chip.gatherOffset.z * gather;
    }
    chip.mesh.position.y += 4 * u * (1 - u) * height * 1.6;
  } else {
    const t = THREE.MathUtils.clamp((age - release) / (settle - release), 0, 1);
    chip.mesh.position.lerpVectors(chip.mid, chip.end, t * t * (3 - 2 * t));
    // Cubic Hermite departure. Keep the wrist's horizontal velocity at
    // release, then let the stack coast to a stop at its own pot slot.
    const tangent = 2 * (settle - release) / (release - pickup) * t * (1 - t) ** 2;
    chip.mesh.position.x += (chip.mid.x - chip.start.x - (chip.gatherOffset?.x ?? 0)) * tangent;
    chip.mesh.position.z += (chip.mid.z - chip.start.z - (chip.gatherOffset?.z ?? 0)) * tangent;
  }
  // Compare in the same clock domain as requestAnimationFrame. Subtracting
  // a fractional start can round the exact deadline one ULP below settle.
  return now >= startedAt + settle;
}

export function createChipFactory(renderer, { cardWidth, style }) {
  const radius = cardWidth * 0.18;
  const height = cardWidth * 0.04;
  const geometry = style ? style.createGeometry(radius, height)
    : new THREE.CylinderGeometry(radius, radius, height, 64, 1, false);
  const cache = new Map();
  const movingChips = [];
  const tmpVector = new THREE.Vector3();
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

  function getMaterials(denom) {
    const key = denom.value;
    if (cache.has(key)) return cache.get(key);
    if (style) {
      const material = style.createMaterial(denom, renderer);
      cache.set(key, { materials: [material], texture: material.map });
      return cache.get(key);
    }
    const topTexture = makeChipTexture(denom.color, denom.value, renderer);
    const topMaterial = new THREE.MeshPhysicalMaterial({
      map: topTexture,
      roughness: 0.65,
      metalness: 0.12,
      clearcoat: 0.15,
      clearcoatRoughness: 0.65
    });
    const sideMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(denom.color),
      roughness: 0.58,
      metalness: 0.16,
      clearcoat: 0.1
    });
    const bottomMaterial = topMaterial.clone();
    const materials = [sideMaterial, topMaterial, bottomMaterial];
    cache.set(key, { materials, texture: topTexture });
    return cache.get(key);
  }

  function disposeMaterials() {
    cache.forEach(({ materials, texture }) => {
      materials.forEach((mat) => mat?.dispose?.());
      texture?.dispose?.();
    });
    cache.clear();
  }

  function disposeMesh(mesh) {
    if (!mesh) return;
    if (Array.isArray(mesh.material)) {
      mesh.material.forEach((mat) => mat?.dispose?.());
    } else {
      mesh.material?.dispose?.();
    }
  }

  function createChipMesh(denom) {
    const { materials } = getMaterials(denom);
    const mesh = new THREE.Mesh(geometry, materials.map((mat) => mat.clone()));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.value = denom.value;
    mesh.rotation.y = Math.random() * Math.PI;
    return mesh;
  }

  function removeChildren(group) {
    while (group.children.length) {
      const child = group.children[group.children.length - 1];
      disposeMesh(child);
      group.remove(child);
    }
  }

  function expandChips(amount) {
    const chips = [];
    splitAmount(amount).forEach(({ denom, count }) => {
      for (let i = 0; i < count; i += 1) {
        chips.push({ denom });
      }
    });
    return chips;
  }

  function buildLayout(group, overrides = {}) {
    const baseLayout = group?.userData?.layout ?? {};
    const rightBase = overrides.right ?? baseLayout.right ?? new THREE.Vector3(1, 0, 0);
    const forwardBase = overrides.forward ?? baseLayout.forward ?? new THREE.Vector3(0, 0, 1);
    let right = rightBase.clone().normalize();
    let forward = forwardBase.clone().normalize();
    let up = right.clone().cross(forward);
    if (up.lengthSq() < 1e-6) {
      up = new THREE.Vector3(0, 1, 0);
      forward = new THREE.Vector3(0, 0, 1);
      right = new THREE.Vector3(1, 0, 0);
    } else {
      up.normalize();
      forward = forward.sub(up.clone().multiplyScalar(forward.dot(up))).normalize();
      right = up.clone().cross(forward).normalize();
    }
    return {
      perRow: Math.max(1, Math.floor(overrides.perRow ?? baseLayout.perRow ?? 5)),
      minCount: Math.max(0, Math.floor(overrides.minCount ?? baseLayout.minCount ?? 0)),
      maxCount: Math.max(0, Math.floor(overrides.maxCount ?? baseLayout.maxCount ?? 0)),
      spacing: overrides.spacing ?? baseLayout.spacing ?? radius * 1.65,
      rowSpacing: overrides.rowSpacing ?? baseLayout.rowSpacing ?? radius * 1.25,
      jitter: overrides.jitter ?? baseLayout.jitter ?? radius * 0.28,
      lift: overrides.lift ?? baseLayout.lift ?? 0,
      right,
      forward,
      up
    };
  }

  function layoutOffsets(count, layout) {
    const offsets = [];
    if (count <= 0) return offsets;
    const perRow = Math.max(1, layout.perRow);
    const rows = Math.ceil(count / perRow);
    const colCenter = (Math.min(count, perRow) - 1) / 2;
    const rowCenter = (rows - 1) / 2;
    for (let index = 0; index < count; index += 1) {
      const row = Math.floor(index / perRow);
      const col = index % perRow;
      const jitterX = (Math.random() - 0.5) * layout.jitter;
      const jitterZ = (Math.random() - 0.5) * layout.jitter;
      const x = (col - colCenter) * layout.spacing + jitterX;
      const z = (row - rowCenter) * layout.rowSpacing + jitterZ;
      offsets.push({ x, z });
    }
    return offsets;
  }

  function scatterChips(group, amount, options = {}) {
    const layout = buildLayout(group, options.layout);
    let chips = expandChips(amount);
    if (!chips.length) return;
    if (layout.maxCount > 0 && chips.length > layout.maxCount) {
      chips = chips.slice(0, layout.maxCount);
    }
    if (layout.minCount > 0 && chips.length < layout.minCount) {
      const fillerDenom = chips[chips.length - 1]?.denom ?? DENOMINATIONS[0];
      while (chips.length < layout.minCount) {
        chips.push({ denom: fillerDenom });
      }
    }
    // A rack has a finite footprint. Additional chips stack on top of
    // existing ones rather than spilling onto the next player's cards.
    const capacity = layout.perRow * layout.perRow;
    const offsets = layoutOffsets(Math.min(capacity, chips.length), layout);
    chips.forEach((chip, index) => {
      const mesh = createChipMesh(chip.denom);
      const offset = offsets[index % capacity];
      const position = new THREE.Vector3();
      position.addScaledVector(layout.right, offset.x);
      position.addScaledVector(layout.forward, offset.z);
      position.y = layout.lift + height * (0.5 + Math.floor(index / capacity));
      mesh.position.copy(position);
      mesh.userData.value = chip.denom.value;
      group.add(mesh);
    });
    group.userData.layout = layout;
  }

  function applyAmount(group, amount, options = {}) {
    const mode = options.mode ?? group?.userData?.mode ?? 'stack';
    const currentMode = group?.userData?.mode ?? 'stack';
    const sameMode = currentMode === mode;
    const sameAmount = group?.userData?.chipValue === amount;
    if (sameAmount && sameMode && mode !== 'scatter') {
      return;
    }
    if (sameAmount && sameMode && mode === 'scatter' && !options.force) {
      return;
    }
    removeChildren(group);
    if (mode === 'scatter') {
      scatterChips(group, amount, options);
    } else {
      let offset = 0;
      splitAmount(amount).forEach(({ denom, count }) => {
        for (let i = 0; i < count; i += 1) {
          const mesh = createChipMesh(denom);
          mesh.position.y = offset + height / 2;
          group.add(mesh);
          offset += height;
        }
      });
    }
    group.userData.mode = mode;
    group.userData.chipValue = amount;
  }

  function createStack(amount = 0, options = {}) {
    const group = new THREE.Group();
    group.userData = {
      mode: options.mode ?? 'stack',
      chipValue: 0,
      layout: options.mode === 'scatter' ? buildLayout(null, options.layout) : group.userData?.layout
    };
    applyAmount(group, amount, options);
    return group;
  }

  function createSingleChip(value) {
    const amount = Math.max(0, Math.floor(value));
    const denom = DENOMINATIONS.find((entry) => entry.value === amount) || DENOMINATIONS[0];
    const group = new THREE.Group();
    group.userData = {
      mode: 'stack',
      chipValue: denom.value,
      layout: null
    };
    const mesh = createChipMesh(denom);
    mesh.position.y = height / 2;
    group.add(mesh);
    return group;
  }

  function disposeStack(group) {
    if (!group) return;
    removeChildren(group);
    group.userData.chipValue = 0;
  }

  function composePosition(origin, layout, offset, liftOverride) {
    const result = origin.clone();
    if (layout) {
      if (layout.right) {
        result.add(tmpVector.copy(layout.right).multiplyScalar(offset.x));
      }
      if (layout.forward) {
        result.add(tmpVector.copy(layout.forward).multiplyScalar(offset.z));
      }
    }
    const lift = liftOverride ?? layout?.lift ?? 0;
    result.y += lift + height / 2;
    return result;
  }

  function animateTransfer(amount, options = {}) {
    const {
      scene,
      start,
      mid,
      end,
      startLayout: startLayoutOverride,
      midLayout: midLayoutOverride,
      endLayout: endLayoutOverride,
      startLift,
      midLift,
      endLift,
      pauseDuration = 0.4,
      toMidDuration = 0.4,
      toEndDuration = 0.6,
      contactTiming,
      startAt,
      compactCarry = false,
      onGrip,
      onTrack,
      onComplete
    } = options;
    if (!scene || amount <= 0 || !start || !mid || !end) return;
    const chips = expandChips(amount);
    if (!chips.length) return;
    const startLayout = buildLayout(null, startLayoutOverride);
    const midLayout = buildLayout(null, midLayoutOverride ?? startLayoutOverride);
    const endLayout = buildLayout(null, endLayoutOverride ?? startLayoutOverride);
    const grouped = contactTiming && compactCarry;
    const capacity = grouped ? startLayout.perRow ** 2 : chips.length;
    const startOffsets = layoutOffsets(Math.min(capacity, chips.length), startLayout);
    const midOffsets = grouped ? null : layoutOffsets(chips.length, midLayout);
    const endOffsets = layoutOffsets(chips.length, endLayout);
    // A large wager moves in neighbouring stacks within one hand span.
    // Keep the first one centred under the fingertip on the release path.
    const piles = Math.min(3, Math.ceil(chips.length / 6));
    const pileOffsets = [0, radius * 2.08, -radius * 2.08];
    // Keep the pad on the top chip of the centre pile. Swap just its
    // initial slot with the nearest exposed chip in the rack. Otherwise a
    // six-chip wager stacks the final chip through the fingertip.
    const lead = Math.floor((chips.length - 1) / piles) * piles;
    let front = lead;
    if (grouped && onGrip) {
      for (let i = Math.max(0, chips.length - capacity); i < chips.length; i++) {
        const next = startOffsets[i % capacity], best = startOffsets[front % capacity];
        if (next.z > best.z || (next.z === best.z && Math.abs(next.x) < Math.abs(best.x))) front = i;
      }
    }

    chips.forEach((chip, index) => {
      const slot = index === lead ? front : index === front ? lead : index;
      const mesh = createChipMesh(chip.denom);
      const startPos = composePosition(start, startLayout, startOffsets[slot % capacity], startLift);
      startPos.y += Math.floor(slot / capacity) * height;
      const offset = grouped ? { x: pileOffsets[index % piles], z: 0 } : midOffsets[index];
      const midPos = composePosition(mid, midLayout, offset, midLift);
      let gatherOffset;
      if (grouped) {
        const layer = Math.floor(index / piles) * height;
        midPos.y += layer;
        gatherOffset = composePosition(start, startLayout, offset, startLift).sub(startPos);
        gatherOffset.y += layer;
      }
      const endPos = composePosition(end, endLayout, endOffsets[index], endLift);
      if (grouped && endLayout.perRow === 1 && !endLayout.rowSpacing) endPos.y += index * height;
      mesh.position.copy(startPos);
      // Only two points are shared. Retain no mesh or scene in the seat.
      if (grouped && onGrip && index === lead) onGrip({ point: mesh.position, release: midPos, radius, height });
      if (index === lead) onTrack?.(mesh.position);
      scene.add(mesh);
      movingChips.push({
        mesh,
        value: chip.denom.value,
        start: startPos,
        mid: midPos,
        end: endPos,
        phase: 'toMid',
        elapsed: 0,
        pause: Math.max(0, pauseDuration),
        toMidDuration: Math.max(0.1, toMidDuration + Math.random() * 0.12),
        toEndDuration: Math.max(0.1, toEndDuration + Math.random() * 0.18),
        contactTiming,
        startAt,
        gatherOffset,
        onComplete
      });
    });
  }

  function update(deltaSeconds = 0, now = performance.now()) {
    if (!movingChips.length) return;
    const clampedDelta = Math.min(0.1, Math.max(0, deltaSeconds));
    for (let i = movingChips.length - 1; i >= 0; i -= 1) {
      const chip = movingChips[i];
      if (!chip.mesh) {
        movingChips.splice(i, 1);
        continue;
      }
      if (chip.contactTiming) {
        if (sampleContactChip(chip, now, height)) finishTransfer(chip, i);
      } else if (Number.isFinite(chip.startAt)) {
        // Showdown uses the same display clock as its hand reset. A dropped
        // frame cannot extend a cosmetic payout into the next round.
        const elapsed = Math.max(0, (now - chip.startAt) / 1000);
        const endAt = chip.toMidDuration + chip.pause;
        if (elapsed >= endAt + chip.toEndDuration) {
          finishTransfer(chip, i);
        } else if (elapsed < chip.toMidDuration) {
          const t = elapsed / chip.toMidDuration;
          chip.mesh.position.lerpVectors(chip.start, chip.mid, easeOutCubic(t));
          chip.mesh.position.y += height * 8 * t * (1 - t);
        } else if (elapsed <= endAt) {
          chip.mesh.position.copy(chip.mid);
        } else {
          const t = (elapsed - endAt) / chip.toEndDuration;
          chip.mesh.position.lerpVectors(chip.mid, chip.end, easeOutCubic(t));
          chip.mesh.position.y += height * 8 * t * (1 - t);
          chip.mesh.rotation.y = t;
        }
      } else if (chip.phase === 'toMid') {
        chip.elapsed += clampedDelta;
        const t = Math.min(1, chip.elapsed / chip.toMidDuration);
        chip.mesh.position.lerpVectors(chip.start, chip.mid, easeOutCubic(t));
        chip.mesh.position.y += height * 8 * t * (1 - t);
        if (t >= 1) {
          chip.phase = chip.pause > 0 ? 'pause' : 'toEnd';
          chip.elapsed = 0;
        }
      } else if (chip.phase === 'pause') {
        chip.elapsed += clampedDelta;
        if (chip.elapsed >= chip.pause) {
          chip.phase = 'toEnd';
          chip.elapsed = 0;
        }
      } else if (chip.phase === 'toEnd') {
        chip.elapsed += clampedDelta;
        const t = Math.min(1, chip.elapsed / chip.toEndDuration);
        chip.mesh.position.lerpVectors(chip.mid, chip.end, easeOutCubic(t));
        chip.mesh.position.y += height * 8 * t * (1 - t);
        chip.mesh.rotation.y += clampedDelta * 2;
        if (t >= 1) {
          finishTransfer(chip, i);
        }
      }
    }
  }

  function finishTransfer(chip, index) {
    chip.mesh.removeFromParent();
    disposeMesh(chip.mesh);
    movingChips.splice(index, 1);
    if (typeof chip.onComplete === 'function') chip.onComplete(chip.value);
  }

  function cancelTransfers() {
    movingChips.splice(0, movingChips.length).forEach((chip) => {
      if (chip.mesh?.parent) {
        chip.mesh.parent.remove(chip.mesh);
      }
      disposeMesh(chip.mesh);
    });
  }

  function dispose() {
    cancelTransfers();
    geometry.dispose();
    disposeMaterials();
  }

  return {
    cancelTransfers,
    createStack,
    createSingleChip,
    setAmount: applyAmount,
    disposeStack,
    dispose,
    chipHeight: height,
    animateTransfer,
    update
  };
}

function splitAmount(amount) {
  let remaining = Math.max(0, Math.floor(amount));
  const stacks = [];
  for (let i = DENOMINATIONS.length - 1; i >= 0; i -= 1) {
    const denom = DENOMINATIONS[i];
    const count = Math.floor(remaining / denom.value);
    if (count > 0) {
      stacks.push({ denom, count });
      remaining -= count * denom.value;
    }
  }
  if (stacks.length === 0) {
    stacks.push({ denom: DENOMINATIONS[0], count: 0 });
  }
  return stacks;
}

function makeChipTexture(color, value, renderer) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, color);
  grad.addColorStop(0.3, color);
  grad.addColorStop(1, '#222');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2.2, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 200; i += 1) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.03})`;
    ctx.fillRect(x, y, 1, 1);
  }

  ctx.lineWidth = 12;
  ctx.strokeStyle = '#fff';
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 3, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 8; i++) {
    ctx.beginPath();
    ctx.lineWidth = 48;
    ctx.arc(size / 2, size / 2, size * 0.42, i * Math.PI / 4, i * Math.PI / 4 + 0.29);
    ctx.stroke();
  }
  ctx.font = 'bold 180px sans-serif';
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(value, size / 2, size / 2, size * 0.56);

  const tex = new THREE.CanvasTexture(canvas);
  applySRGBColorSpace(tex);
  tex.anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() ?? 4;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  return tex;
}
