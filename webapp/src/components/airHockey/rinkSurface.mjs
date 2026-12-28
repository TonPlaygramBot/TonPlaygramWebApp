import * as THREE from 'three';

// Atlas and simulation coordinates need not have the same aspect ratio.
export function rinkDecalMetrics(field, width, height) {
  const yPerX = (field.w / field.h) * (height / width);
  const columnPitch = width / 47;
  return { yPerX, columnPitch, rowPitch: columnPitch * yPerX };
}

function surfaceTexture(field) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  const w = canvas.width = 1024, h = canvas.height = 2048;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const { columnPitch, rowPitch, yPerX } = rinkDecalMetrics(field, w, h);
  const center = w / 2;
  const circle = (x, y, r) => ctx.ellipse(x, y, r, r * yPerX, 0, 0, Math.PI * 2);
  function ring(x, y, radius, ink, width, fill) {
    ctx.beginPath();
    circle(x, y, radius);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.lineWidth = width;
    ctx.strokeStyle = ink;
    ctx.stroke();
  }
  function line(x1, y1, x2, y2, ink, width) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = ink;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  const base = ctx.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, '#a7cce1');
  base.addColorStop(.23, '#e3edf4');
  base.addColorStop(.5, '#f3f4f3');
  base.addColorStop(.78, '#efe9e7');
  base.addColorStop(1, '#ebc4b9');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  const navy = '#142f48';
  const blue = '#00639c', red = '#bd3037';
  for (const ink of [blue, red]) {
    ctx.save();
    if (ink === red) {
      ctx.translate(w, h);
      ctx.rotate(Math.PI);
    }
    ctx.strokeStyle = ink;
    ctx.lineWidth = 7;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(30, -40, w - 60, h / 2 + 17, 26);
    else ctx.rect(30, -40, w - 60, h / 2 + 17);
    ctx.stroke();

    // Printed crease follows the physical goal mouth.
    const crease = (field.goalW / field.w) * center + 50;
    ring(center, 0, crease, ink, 9, ink + '2e');
    ring(center, 0, crease - 15, ink, 3);
    for (const x of [w * .232, w * .768]) {
      const y = h * .212;
      ring(x, y, 80, ink, 7);
      ring(x, y, 12, ink, 2, ink);
      for (const sign of [-1, 1]) {
        line(x + sign * 85, y - 15, x + sign * 66, y - 15, ink, 5);
        line(x + sign * 85, y + 15, x + sign * 66, y + 15, ink, 5);
      }
    }
    ctx.font = 'bold 29px sans-serif';
    ctx.fillStyle = navy;
    ctx.fillText('TONPLAYGRAM ARENA', center, 289);
    line(30, h * .333, w - 30, h * .333, ink + 'bf', 8);
    ctx.restore();
  }
  line(0, h / 2, w, h / 2, navy, 10);
  ring(center, h / 2, 164, navy, 9, '#dee6ea');
  ring(center, h / 2, 148, navy, 4, navy);
  ring(center, h / 2, 137, '#f7c994', 3);
  ctx.fillStyle = '#f3fafd';
  ctx.font = 'italic 900 88px sans-serif';
  ctx.fillText('TPG', center - 4, h / 2 + 13);
  ctx.font = 'bold 24px sans-serif';
  ctx.fillStyle = '#f7c994';
  ctx.fillText('AIR HOCKEY', center, h / 2 + 58);

  // Fine curved scuffs left in the laminate. Use a stable pattern each match.
  let seed = 41;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 900; i++) {
    const angle = random() * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(random() * w, random() * h, 65 + random() * 295, angle, angle + .09 + random() * .6);
    ctx.strokeStyle = i % 3 ? '#ffffff30' : '#15344811';
    ctx.lineWidth = random() + .25;
    ctx.stroke();
  }
  // Three batched fills give each drilled air outlet a rim and dark bore.
  for (const [ink, radius, offset] of [
    ['#ffffffc0', 3.2, .72], ['#21374973', 2.8, -.32], ['#071925bf', 1.85, 0]
  ]) {
    ctx.fillStyle = ink;
    ctx.beginPath();
    for (let y = rowPitch / 2; y < h; y += rowPitch) {
      for (let x = columnPitch / 2; x < w; x += columnPitch) {
        ctx.moveTo(x + radius, y + offset);
        circle(x, y + offset, radius);
      }
    }
    ctx.fill();
  }
  // Soft ambient occlusion under the rail overhangs.
  for (const [x, y, dx, dy] of [[0, 0, 62, 0], [w, 0, -62, 0], [0, 0, 0, 64], [0, h, 0, -64]]) {
    const shadow = ctx.createLinearGradient(x, y, x + dx, y + dy);
    shadow.addColorStop(0, '#031120b8');
    shadow.addColorStop(.18, '#07142358');
    shadow.addColorStop(1, '#07142300');
    ctx.fillStyle = shadow;
    ctx.fillRect(0, 0, w, h);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// The puck and mallets travel on a single plane. Project soft contact shadows
// directly into the lit deck without a shadow camera or another render pass.
export function buildRinkSurface(field, contacts) {
  const material = new THREE.MeshStandardMaterial({
    color: 0xe1e7ea, map: surfaceTexture(field), roughness: .245, metalness: .045
  });
  if (!contacts) return material;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.home = { value: contacts.player.position };
    shader.uniforms.away = { value: contacts.opponent.position };
    shader.uniforms.disc = { value: contacts.puck.position };
    shader.uniforms.radii = { value: new THREE.Vector2(contacts.malletRadius, contacts.puckRadius) };
    shader.vertexShader = 'varying vec2 deckXZ;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n deckXZ = vec2(position.x, -position.y);'
    );
    shader.fragmentShader = `
      varying vec2 deckXZ;
      uniform vec3 home, away, disc;
      uniform vec2 radii;
      float occlusion(vec2 d, float height) {
        float contact = 1. - smoothstep(.86, 1.31, length(d));
        float penumbra = 1. - smoothstep(.58, 1.7, length(d - vec2(.4, -.28) * height));
        return (1. - .68 * contact) * (1. - .42 * penumbra);
      }
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      outgoingLight *= occlusion((deckXZ - home.xz) / radii.x, 1.)
        * occlusion((deckXZ - away.xz) / radii.x, 1.)
        * occlusion((deckXZ - disc.xz) / radii.y, .5);
      #include <opaque_fragment>
    `);
  };
  return material;
}
