import * as THREE from 'three';

/** Detailed sleeves need the upper arm through the elbow on a return.
 * The standard athletes keep their original forearm crop. */
export function firstPersonArmIndices(mesh: THREE.SkinnedMesh, detailed = false, sleeve?: Int8Array) {
  const { index, attributes } = mesh.geometry;
  const { skinIndex, skinWeight } = attributes;
  const indices: number[] = [];
  if (!skinIndex || !skinWeight) return indices;
  const arm = mesh.skeleton.bones.map(bone =>
    /forearm|lowerarm|hand|finger|thumb|index|middle|ring|pinky/.test(
      bone.name.toLowerCase().replace(/[_.\-\s]/g, '')
    )
  );
  // Keep a short section above the elbow for a continuous sleeve on returns.
  // Including the whole upper arm can put the shoulder in front of the camera.
  const upper = detailed ? mesh.skeleton.bones.map(bone => {
    if (!/(?:left|right)arm$/i.test(bone.name)) return;
    const forearm = bone.children.find(b => /forearm$/i.test(b.name));
    if (!forearm) return;
    const elbow = forearm.getWorldPosition(new THREE.Vector3());
    const axis = bone.getWorldPosition(new THREE.Vector3()).sub(elbow);
    return { elbow, axis, limit: .35 * axis.lengthSq() };
  }) : undefined;
  const forearms = sleeve && mesh.skeleton.bones.map(bone => {
    if (!/forearm$/i.test(bone.name)) return;
    const hand = bone.children.find(b => /hand$/i.test(b.name));
    if (!hand) return;
    const wrist = hand.getWorldPosition(new THREE.Vector3());
    const axis = bone.getWorldPosition(new THREE.Vector3()).sub(wrist);
    const lengthSq = axis.lengthSq();
    if (lengthSq < 1e-8) return;
    return { wrist, axis, lengthSq };
  });
  const point = new THREE.Vector3(), delta = new THREE.Vector3();
  const visible = new Uint8Array(skinIndex.count);
  for (let v = 0; v < skinIndex.count; v++) {
    let weight = 0, pull = 0;
    let sampled = false;
    for (let k = 0; k < skinIndex.itemSize; k++) {
      const index = skinIndex.getComponent(v, k);
      const influence = skinWeight.getComponent(v, k);
      if (arm[index]) weight += influence;
      const segment = upper?.[index];
      const fore = forearms?.[index];
      if (!(influence > 0) || !(segment || fore)) continue;
      if (!sampled) {
        mesh.getVertexPosition(v, point).applyMatrix4(mesh.matrixWorld);
        sampled = true;
      }
      if (segment) {
        const along = delta.subVectors(point, segment.elbow).dot(segment.axis);
        if (along <= segment.limit) weight += influence;
        if (sleeve && segment.limit > 0)
          pull += influence * THREE.MathUtils.smoothstep(1 + .35 * along / segment.limit, .45, 1.35);
      }
      if (fore) {
        const along = delta.subVectors(point, fore.wrist).dot(fore.axis) / fore.lengthSq;
        pull += influence * THREE.MathUtils.smoothstep(along, .45, 1.35);
      }
    }
    if (weight > .16) {
      visible[v] = 1;
      if (sleeve) sleeve[v] = Math.round(127 * Math.min(1, pull));
    }
  }
  const count = index?.count ?? skinIndex.count;
  for (let i = 0; i + 2 < count; i += 3) {
    const a = index ? index.getX(i) : i;
    const b = index ? index.getX(i + 1) : i + 1;
    const c = index ? index.getX(i + 2) : i + 2;
    if (visible[a] && visible[b] && visible[c]) indices.push(a, b, c);
    else if (sleeve) {
      // Pin the actual cut, including coarse triangles with mixed weights.
      if (visible[a]) sleeve[a] = 127;
      if (visible[b]) sleeve[b] = 127;
      if (visible[c]) sleeve[c] = 127;
    }
  }
  return indices;
}

// A first-person view shares the actor's original pose and attributes. The
// sleeve ends turn down beyond the near edge. Do not shift the hands, racket,
// camera, touch rays, or any full-body or opponent view.
function sleeveMaterial(source: THREE.Material) {
  const material = source.clone();
  material.customProgramCacheKey = () => source.customProgramCacheKey() + ':racket-sleeve';
  material.onBeforeCompile = (shader, renderer) => {
    source.onBeforeCompile.call(material, shader, renderer);
    shader.vertexShader = 'attribute float sleeveEnd;\n' + shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      gl_Position.y -= sleeveEnd * max(0., gl_Position.y + 1.15 * gl_Position.w);`
    );
  };
  return material;
}

export function racketArmPart(mesh: THREE.Mesh, detailed: boolean) {
  const full = mesh.geometry;
  const source = mesh.material;
  const sleeve = detailed && full.attributes.skinIndex ? new Int8Array(full.attributes.skinIndex.count) : undefined;
  const indices = (mesh as THREE.SkinnedMesh).isSkinnedMesh
    ? firstPersonArmIndices(mesh as THREE.SkinnedMesh, detailed, sleeve)
    : [];
  let arms: THREE.BufferGeometry | null = null;
  let kit = source;
  if (indices.length) {
    arms = new THREE.BufferGeometry();
    arms.attributes = { ...full.attributes };
    arms.morphAttributes = full.morphAttributes;
    arms.morphTargetsRelative = full.morphTargetsRelative;
    arms.setIndex(indices);
    if (sleeve) {
      arms.setAttribute('sleeveEnd', new THREE.Int8BufferAttribute(sleeve, 1, true));
      kit = Array.isArray(source) ? source.map(sleeveMaterial) : sleeveMaterial(source);
    }
  }
  const visible = mesh.visible;
  const show = (first: boolean) => {
    mesh.visible = visible && (!first || !!arms);
    mesh.geometry = first && arms ? arms : full;
    mesh.material = first ? kit : source;
  };
  return {
    mesh, arms, show,
    dispose() {
      show(false);
      arms?.dispose();
      if (kit !== source) for (const m of Array.isArray(kit) ? kit : [kit]) m.dispose();
    }
  };
}

export function racketArms(model: THREE.Group) {
  const parts: ReturnType<typeof racketArmPart>[] = [];
  model.traverse(node => {
    const mesh = node as THREE.Mesh;
    if (mesh.isMesh) parts.push(racketArmPart(mesh, true));
  });
  return {
    show(first: boolean) { for (const part of parts) part.show(first); },
    dispose() { for (const part of parts) part.dispose(); }
  };
}
