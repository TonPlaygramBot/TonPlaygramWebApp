import * as T from 'three';

// All coordinates in metres. The floor plan and walking limits share the same
// furniture footprints. None of these meshes participate in street collisions.
type Shape =
  'stone' | 'box' | 'wood' | 'wall' | 'round' | 'glow' | 'metal' | 'fruit' | 'ring' | 'glass' | 'shade';
type Item = { matrix: T.Matrix4; color: number };
export class BusinessRoom {
  readonly group = new T.Group();
  private batches = new Map<Shape, Item[]>();
  private blocks: { x: number; z: number; w: number; d: number }[] = [];
  private textures = new Set<T.Texture>();
  private dead = false;
  private state: number;
  constructor(
    seed: number,
    private invalidate: () => void
  ) {
    this.state = seed;
  }
  random() {
    this.state = (Math.imul(1664525, this.state) + 1013904223) >>> 0;
    return this.state / 4294967296;
  }
  part(
    shape: Shape,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0
  ) {
    const matrix = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz));
    matrix.scale(new T.Vector3(w, h, d)).setPosition(x, y, z);
    if (!this.batches.has(shape)) this.batches.set(shape, []);
    this.batches.get(shape)!.push({ matrix, color });
  }
  box = (
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0
  ) => {
    this.part('box', color, x, y, z, w, h, d, rx, ry, rz);
  };
  footprint(x: number, z: number, w: number, d: number) {
    this.blocks.push({ x, z, w: w / 2 + 0.21, d: d / 2 + 0.21 });
    this.part('shade', 0x2a1610, x, 0.005, z, w * 1.55, 0.001, d * 1.48);
  }
  clear(x: number, z: number) {
    return (
      Math.abs(x) < 2.45 &&
      z > -0.99 &&
      z < 2.96 &&
      !this.blocks.some((b) => Math.abs(b.x - x) < b.w && Math.abs(b.z - z) < b.d)
    );
  }
  // A blank canvas or failed texture request leaves a fully coloured room.
  private texture(material: T.MeshStandardMaterial, url: string, repeat: number, normal = false) {
    new T.TextureLoader().load(
      url,
      (t) => {
        if (this.dead) {
          t.dispose();
          return;
        }
        t.wrapS = t.wrapT = T.RepeatWrapping;
        t.repeat.set(repeat, repeat);
        if (normal) {
          material.normalMap = t;
          material.normalScale.setScalar(0.35);
        } else {
          t.colorSpace = T.SRGBColorSpace;
          material.map = t;
        }
        this.textures.add(t);
        material.needsUpdate = true;
        this.invalidate();
      },
      undefined,
      () => {}
    );
  }
  sign(label: string, x: number, y: number, z: number, width: number, height: number, bakery = false) {
    this.panel(x, y, z, width, height, 128, (ctx) => {
      ctx.fillStyle = '#162125';
      ctx.fillRect(0, 0, 768, 128);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff0c6';
      ctx.font = 'bold 74px system-ui, sans-serif';
      if (bakery) {
        ctx.fillStyle = '#050816';
        ctx.fillRect(0, 0, 768, 128);
        ctx.fillStyle = '#ffb534';
        for (let i = 0; i < 3; i++)
          for (let j = 0; j < 3; j++) ctx.fillRect(30 + 19 * i, 22 + 28 * j, 17, 26);
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#e4f5ff';
        ctx.strokeText(label, 424, 64, 622);
        ctx.fillStyle = '#3874c8';
        ctx.fillText(label, 424, 64, 622);
      } else ctx.fillText(label, 384, 63, 718);
      ctx.fillStyle = '#bc9766';
      ctx.fillRect(12, 118, 744, 3);
    });
  }
  panel(
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    pixelsHigh: number,
    paint: (ctx: CanvasRenderingContext2D) => void
  ) {
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = pixelsHigh;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    paint(ctx);
    const t = new T.CanvasTexture(canvas);
    t.colorSpace = T.SRGBColorSpace;
    this.textures.add(t);
    const m = new T.Mesh(new T.PlaneGeometry(width, height), new T.MeshBasicMaterial({ map: t }));
    m.position.set(x, y, z);
    this.group.add(m);
  }
  build() {
    for (const [shape, items] of this.batches) {
      let geometry: T.BufferGeometry;
      let material: T.Material;
      if (shape === 'shade') {
        geometry = new T.PlaneGeometry().rotateX(-Math.PI / 2);
        const data = new Uint8Array(32 * 32 * 4).fill(255);
        for (let i = 0; i < 1024; i++) {
          const edge = Math.max(Math.abs((i % 32) - 15.5), Math.abs((i >> 5) - 15.5)) / 16;
          data[i * 4 + 3] = Math.round(128 * (1 - T.MathUtils.smoothstep(edge, 0.42, 1)));
        }
        const map = new T.DataTexture(data, 32, 32);
        map.magFilter = T.LinearFilter;
        map.needsUpdate = true;
        this.textures.add(map);
        material = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
      } else if (shape === 'glow') {
        geometry = new T.BoxGeometry();
        material = new T.MeshBasicMaterial({ toneMapped: false });
      } else {
        // Only the top of the inset tile is exposed. Grout is the solid
        // floor underneath. Keep its original height, UVs and footprint.
        if (shape === 'stone') geometry = new T.PlaneGeometry().rotateX(-Math.PI / 2).translate(0, 0.5, 0);
        else if (shape === 'round') geometry = new T.CylinderGeometry(0.5, 0.5, 1, 12);
        else if (shape === 'fruit') geometry = new T.SphereGeometry(0.5, 8, 5);
        else if (shape === 'ring') geometry = new T.TorusGeometry(0.4, 0.1, 5, 20);
        else geometry = new T.BoxGeometry();
        const finish = new T.MeshStandardMaterial({
          roughness: shape === 'metal' ? 0.31 : 0.76,
          metalness: shape === 'metal' ? 0.62 : 0
        });
        if (shape === 'glass')
          Object.assign(finish, { transparent: true, opacity: 0.18, roughness: 0.12, depthWrite: false });
        if (shape === 'stone') {
          // Small seeded aggregate and edge wear, generated once per visit.
          const pixels = new Uint8Array(128 * 128 * 4).fill(255);
          for (let i = 0; i < 128 * 128; i++) {
            const u = i % 128,
              v = i >> 7;
            const edge = Math.min(u, v, 127 - u, 127 - v);
            const l = 234 + this.random() * 20 - (edge === 0 ? 34 : edge === 1 ? 12 : 0);
            pixels.fill(l, i * 4, i * 4 + 3);
          }
          const tile = new T.DataTexture(pixels, 128, 128);
          tile.generateMipmaps = true;
          tile.minFilter = T.LinearMipMapLinearFilter;
          tile.magFilter = T.LinearFilter;
          tile.needsUpdate = true;
          this.textures.add(tile);
          finish.map = tile;
          finish.roughness = 0.49;
        }
        if (shape === 'wood') this.texture(finish, '/assets/arena/woodfloor070-color-512.jpg', 1);
        if (shape === 'wall') {
          this.texture(
            finish,
            '/assets/tirana-streets/materials/storefront-plastered-wall-nor_gl.webp',
            3,
            true
          );
        }
        // Bake a modest lower-edge falloff into the shared unit meshes.
        // Three multiplies these weights by each instance's material tint.
        if (shape === 'wall' || shape === 'wood' || shape === 'box') {
          const p = geometry.getAttribute('position');
          const rgb = new Uint8Array(p.count * 3);
          for (let i = 0; i < p.count; i++)
            rgb.fill(p.getY(i) < 0 ? (shape === 'wall' ? 167 : 206) : 255, i * 3, i * 3 + 3);
          geometry.setAttribute('color', new T.BufferAttribute(rgb, 3, true));
          finish.vertexColors = true;
        }
        material = finish;
      }
      const mesh = new T.InstancedMesh(geometry, material, items.length);
      mesh.name = 'shop-' + shape;
      const color = new T.Color();
      items.forEach(({ matrix, color: tint }, i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color.setHex(tint));
      });
      this.group.add(mesh);
    }
    this.batches.clear();
  }
  dispose() {
    if (this.dead) return;
    this.dead = true;
    for (const child of this.group.children) {
      if (child instanceof T.InstancedMesh) child.dispose();
      if (child instanceof T.Mesh) {
        child.geometry.dispose();
        child.material.dispose();
      }
    }
    for (const texture of this.textures) texture.dispose();
    this.textures.clear();
    this.group.clear();
  }
}
