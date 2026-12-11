import * as THREE from 'three';

function texture(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function packet(c: CanvasRenderingContext2D) {
  c.fillStyle = '#fff4cf';
  c.fillRect(0, 0, 256, 384);
  c.fillStyle = '#162f55';
  c.fillRect(0, 0, 256, 40);
  c.fillRect(0, 327, 256, 57);
  c.fillRect(0, 138, 256, 105);
  c.fillStyle = '#d4282b';
  for (const y of [42, 128, 245, 317]) c.fillRect(0, y, 256, 8);
  c.fillStyle = '#ffffff';
  c.textAlign = 'center';
  c.font = '900 88px sans-serif';
  c.fillText('MIELL', 128, 222, 231);
  c.fillStyle = '#162f55';
  c.font = '900 36px sans-serif';
  c.fillText('TIRANA 27', 128, 299, 214);
  c.fillStyle = '#c18b2a';
  c.fillRect(125, 66, 6, 58);
  for (let i = 0; i < 3; i++) for (const side of [-1, 1]) {
    c.beginPath();
    c.ellipse(128 + side * 16, 68 + i * 18, 16, 7, -side * .54, 0, Math.PI * 2);
    c.fill();
  }
}

// Draw the folds into one paper mesh. Both broad faces carry the same print.
export function flourBag() {
  const shape = new THREE.BoxGeometry(.22, .30, .105, 12, 24, 4);
  const { position, normal, uv } = shape.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const fold = THREE.MathUtils.smoothstep(y, .065, .135);
    const crease = Math.sin(92 * x + 18 * y) * .003 + Math.cos(126 * x - 14 * y) * .002;
    const bulge = 1.18 - .31 * (x / .11) ** 4 - .1 * (y / .15) ** 4;
    position.setXYZ(i, x * (1 + fold * .08), y + crease * fold,
      z * bulge * (1 - .92 * fold) + crease);
    if (!normal.getZ(i)) uv.setXY(i, 0, .5 + y / .30);
  }
  shape.computeVertexNormals();
  const map = texture(256, 384, packet);
  map.anisotropy = 4;
  return new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ map, roughness: .94 }));
}

export function flourStencil() {
  return texture(256, 256, c => {
    c.translate(128, 128);
    c.fillStyle = '#fffcf2';
    c.beginPath();
    c.arc(0, 0, 96, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#fffcf2';
    c.lineWidth = 5;
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.arc(0, 0, 105, i * Math.PI / 2 + .08, i * Math.PI / 2 + 1.49);
      c.stroke();
    }
    // Negative space lets the street surface supply the lettering.
    c.globalCompositeOperation = 'destination-out';
    c.textAlign = 'center';
    c.font = '900 102px sans-serif';
    c.fillText('T27', 0, 38, 165);
    c.fillRect(-44, -57, 88, 7);
    c.fillRect(-44, 52, 88, 7);
    for (let i = 0; i < 1850; i++) {
      if (i === 1300) c.globalCompositeOperation = 'source-over';
      const a = i * 2.4, r = i < 1300 ? 96 * Math.sqrt(i / 1300) : 90 + i % 36;
      const size = .5 + (i % 9) * .2;
      c.globalAlpha = .28 + .07 * (i % 8);
      c.fillRect(r * Math.cos(a), r * Math.sin(a), size, size);
    }
  });
}

// Reuse a single soft cloud texture for the plumes curling off the paving.
export function flourDust() {
  const map = texture(128, 128, c => {
    for (let i = 0; i < 96; i++) {
      const r = 42 * Math.sqrt(i / 96), size = 22 - i % 14;
      const x = 64 + Math.cos(i * 2.4) * r, y = 64 + Math.sin(i * 2.4) * r;
      const falloff = c.createRadialGradient(x, y, 0, x, y, size);
      falloff.addColorStop(0, '#fffef59c');
      falloff.addColorStop(1, '#fffef500');
      c.fillStyle = falloff;
      c.fillRect(x - size, y - size, size * 2, size * 2);
    }
  });
  const cloud = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }), 18);
  cloud.frustumCulled = false;
  const puff = new THREE.Object3D();
  function update(at: THREE.Vector3, life: number) {
    cloud.visible = life < .72;
    if (!cloud.visible) return;
    cloud.position.copy(at);
    cloud.material.opacity = .85 * (1 - THREE.MathUtils.smoothstep(life, .04, .72));
    for (let i = 0; i < cloud.count; i++) {
      const u = THREE.MathUtils.smoothstep(life, (i % 4) * .015, .44 + (i % 5) * .08);
      const a = i * 2.4, r = Math.sqrt(u) * (.44 + .10 * (i % 7));
      const size = .17 + .56 * Math.sqrt(u);
      puff.position.set(r * Math.cos(a), size * .38 + u * (.18 + (i % 5) * .09), r * Math.sin(a));
      puff.scale.setScalar(size);
      puff.rotation.set(-.46, 0, a + Math.cos(a) * u);
      puff.updateMatrix();
      cloud.setMatrixAt(i, puff.matrix);
    }
    cloud.instanceMatrix.needsUpdate = true;
  }
  return { cloud, update };
}
