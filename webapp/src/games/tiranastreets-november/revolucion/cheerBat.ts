import * as THREE from 'three';

// The two prints face opposite sides so the number stays readable from the
// follow camera and from the front of the stage.
function stadiumPrint() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const c = canvas.getContext('2d')!;
  c.scale(.25, .25);
  const gold = '#ffcc38', ink = '#17142b', white = '#fff9df';
  function band(y: number, h: number, color: string) {
    c.fillStyle = color;
    c.fillRect(0, y, 1024, h);
  }
  band(0, 2048, '#f21836');
  band(105, 68, ink);
  band(113, 26, gold);
  band(183, 11, white);
  band(1236, 214, ink);
  band(1248, 28, gold);
  band(1400, 19, white);
  band(1505, 440, ink);
  for (let y = 1540; y <= 1930; y += 63) band(y, 18, '#413855');
  band(1936, 28, gold);
  for (const x of [256, 768]) {
    c.save();
    c.translate(x, 0);
    c.fillStyle = gold;
    c.beginPath();
    for (let j = 0; j < 10; j++) {
      const angle = j * Math.PI / 5, r = j % 2 ? 40 : 90;
      c.lineTo(r * Math.sin(angle), 335 - r * Math.cos(angle));
    }
    c.closePath();
    c.fill();
    for (const side of [-1, 1]) {
      c.fillStyle = white;
      c.fillRect(side * 141 - 25, 329, 50, 15);
      c.fillStyle = gold;
      c.beginPath();
      c.moveTo(side * 199, 465);
      c.lineTo(side * 175, 882);
      c.lineTo(side * 160, 875);
      c.fill();
    }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'italic 1000 360px sans-serif';
    c.lineJoin = 'round';
    c.lineWidth = 45;
    c.strokeStyle = ink;
    c.strokeText('27', 0, 715, 305);
    c.lineWidth = 12;
    c.strokeStyle = gold;
    c.strokeText('27', 0, 699, 305);
    c.fillStyle = white;
    c.fillText('27', 0, 699, 305);
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.moveTo(-167, 1010 + 80 * i);
      c.lineTo(0, 940 + 80 * i);
      c.lineTo(167, 1010 + 80 * i);
      c.lineWidth = 36;
      c.strokeStyle = i === 0 ? white : gold;
      c.stroke();
    }
    c.font = '900 91px sans-serif';
    c.fillText('TIRANA', 0, 1345, 362);
    c.restore();
  }
  for (const x of [0, 512, 1024]) {
    c.fillStyle = '#54031977';
    c.fillRect(x - 8, 0, 16, 2048);
    c.fillStyle = '#ffd5aa77';
    c.fillRect(x - 3, 0, 6, 2048);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 2;
  return map;
}

/** Inflatable stadium noisemaker, pivoted at the palm. Clone the finished group. */
export function createCheerBat(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Tirana 27 · inflatable cheer bat';
  const profile = [
    [0,-94],[27,-92],[37,-86],[39,-75],[34,-66],[27,-61],[26,-45],[28,94],
    [32,128],[43,178],[60,270],[72,359],[81,476],[86,610],[88,720],[87,752],
    [83,771],[73,786],[58,795],[36,801],[0,804]
  ];
  const geometry = new THREE.LatheGeometry(profile.map(([r,y]) => new THREE.Vector2(r, y)), 40, -Math.PI / 2);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const t = uv.getX(i) * 2 * Math.PI;
    // The pinched edge and slight ripples catch highlights like inflated foil.
    const fold = Math.abs(Math.cos(t)) ** 72;
    position.setX(i, position.getX(i) * (1 + .055 * fold));
    position.setZ(i, position.getZ(i) * (1 - .18 * fold + .009 * Math.sin(14 * t)));
    uv.setY(i, (position.getY(i) + 94) / 898);
  }
  geometry.scale(.001, .001, .001);
  geometry.computeVertexNormals();
  const map = stadiumPrint();
  const vinyl = new THREE.MeshPhongMaterial({
    map, emissiveMap: map, emissive: 0x666666, shininess: 78, specular: 0xe89e96
  });
  group.add(new THREE.Mesh(geometry, vinyl));
  return group;
}
