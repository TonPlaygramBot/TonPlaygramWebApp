// A single 512² material atlas for all the people in a venue. RGB 208 is
// neutral dye. Darks shade the underlying fabric / complexion, and white
// marks the highlights (eyes, seams, etc.) independently of skin tone.
export function spectatorAtlas(T) {
  if (typeof Path2D !== 'function') return null;
  const canvas = typeof document !== 'undefined' && document.createElement('canvas');
  const c = canvas && canvas.getContext('2d');
  if (!c?.createRadialGradient) return null;
  canvas.width = canvas.height = 512;
  c.fillStyle = '#d0d0d0';
  c.fillRect(0, 0, 512, 512);
  c.lineJoin = c.lineCap = 'round';

  function oval(x, y, w, h, fill) {
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
  }
  function stroke(path, colour, width) {
    c.lineWidth = width;
    c.strokeStyle = colour;
    c.stroke(new Path2D(path));
  }
  function shade(x, y, w, h, colour) {
    c.save();
    c.translate(x, y);
    c.scale(w, h);
    const gradient = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, colour);
    gradient.addColorStop(1, 'transparent');
    c.fillStyle = gradient;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }

  // The local domain is -50..50, 0..100. The ears, chin, cheekbones
  // and bridge of the nose also have volume in the mesh.
  function portrait(style) {
    const smile = [2, 5, 1, 4, 2, 0, 6, 3][style];
    const beard = style === 2 || style === 5;
    const specs = style === 3 || style === 5;
    const arch = [12, 9, 14, 13, 9, 15, 11, 10][style];
    shade(0, 0, 49, 21, '#30181573');
    shade(0, 60, 12, 28, '#77372780');
    shade(0, 83, 17, 5, '#5b363878');
    if (beard) {
      c.fillStyle = style === 5 ? '#21191acf' : '#34253380';
      c.fill(new Path2D('M-50 21 Q-36 70 -21 69 Q0 65 21 69 Q36 70 50 21 L50 100 H-50Z'));
    }
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      shade(36, 51, 21, 13, '#ed726453');
      shade(20, 33, 19, 14, '#4d27247f');
      shade(21, 40, 17, 4, '#652f274d');
      // Lid, iris, pupil and a small reflected arena light.
      c.fillStyle = '#f7efea';
      c.fill(new Path2D('M9 35 Q17 27 28 33 Q21 38 9 35'));
      oval(18, 33.4, 3.9, 3.5, style % 3 ? '#4c3830' : '#515c61');
      oval(18, 33.5, 2.45, 2.7, '#121014');
      oval(16.9, 32.8, .93, .97, 'white');
      stroke('M9 35 Q17 27 29 33', '#211b20', style % 2 ? 1.5 : 1.1);
      stroke('M10 31 Q16 25 27 30', '#74504d80', .85);
      stroke('M8 24 Q21 ' + arch + ' 32 23', '#392829', style % 2 ? 2.3 : 3.5);
      if (specs) {
        stroke('M0 31 H5 C5 25 34 25 34 30 C34 47 6 48 5 31 M34 30 L46 25', '#22202a', 1.95);
        stroke('M9 31 L13 29', '#ffffffa0', 1.5);
      }
      shade(9, 57, 7, 5, '#a96458a0');
      oval(5, 60, 2.8, 1.4, '#57322a');
      if (beard) stroke('M1 67 Q11 65 15 74', '#302429bd', 3);
      c.restore();
    }
    shade(-1, 48, 5, 14, '#ffe8df96');
    const mouth = 'M-15 ' + (75-smile) + ' Q0 ' + (77+smile) + ' 15 ' + (75-smile);
    stroke(mouth, style % 2 ? '#974a59' : '#8b544e', 3);
    stroke(mouth, '#51282a', 1.6);
    if (smile > 3) stroke('M-10 74 Q0 78 10 74', '#fff7ee', 2.1);
  }

  function top(style) {
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      shade(43, 30, 12, 57, '#171b2bc9');
      stroke('M44 18 Q38 34 41 63', '#4a4f5e8a', 1.5);
      stroke('M41 26 Q35 36 28 37', '#36343a45', 2);
      stroke('M41 26 Q35 34 28 36', '#f8f7ff50', 1);
      if (style === 1) {
        // Open track jacket with a ribbed zip and contrasting undershirt.
        c.fillStyle = '#e8e8e8';
        c.fill(new Path2D('M0 0 H20 Q6 29 0 76Z'));
        stroke('M20 0 Q5 28 0 76 L0 100', '#1e2231', 2.8);
        stroke('M20 0 Q5 28 0 76 L0 100', '#f6f7fa', .79);
        stroke('M33 65 L20 84', '#55555b', 1.6);
      } else if (style === 2) {
        for (let i=26; i<80; i+=16) stroke('M0 ' + i + ' q16 0 46 -4', '#525562', 7);
      } else if (style === 0) {
        stroke('M22 0 L42 12 M29 0 L47 10', '#fdfdfd', 1.75);
        stroke('M20 0 Q19 15 0 18', '#666674', 4);
        stroke('M20 0 Q19 15 0 18', '#fafafa', 1.5);
      } else {
        stroke('M0 23 Q26 9 26 0', '#525768', 7);
        stroke('M10 17 L11 34', '#f5f7f7', 1.6);
        stroke('M0 66 L14 66 L28 83 H0', '#737376', 1.1);
      }
      c.restore();
    }
    if (style === 0) {
      stroke('M13 23 L24 23 L22 29 L18 31 L14 29Z', '#fafafa', 1.3);
      stroke('M16 25 H21 L18 29', '#fff', 1.3);
    }
    shade(4, 98, 62, 21, '#121526ad');
    stroke('M-34 86 Q-9 92 30 80 M-21 93 Q14 87 37 89', '#61616887', 2.2);
    stroke('M-21 91 Q14 85 37 87', '#f4f4f46d', 1);
  }

  for (let tile=0; tile<16; tile++) {
    c.save();
    c.translate(128*(tile%4) + 64, 128*Math.floor(tile/4) + 8);
    c.scale(1.12, 1.12);
    c.beginPath();
    c.rect(-54, -4, 108, 108);
    c.clip();
    if (tile < 8) portrait(tile);
    else if (tile < 12) top(tile-8);
    else if (tile === 14) {
      // Finger separations and creases follow the articulated hand.
      for (let x=-22;x<=22;x+=22) {
        stroke('M' + x + ' 49 l-2 37', '#472527be', 3.4);
        stroke('M' + (x+5) + ' 51 l-2 33', '#ffffff60', 2);
      }
      stroke('M-34 12 Q0 16 34 11', '#68434a66', 1.5);
    } else if (tile === 15) {
      stroke('M-45 78 Q0 68 45 78 M0 0 V69', '#525561', 1.45);
      stroke('M-14 32 L0 54 L14 32 M-8 30 H8', '#f2f2f2', 4);
    } else {
      for (let i=-53; i<55; i+=2) {
        const part = tile === 12 ? 27 : -18;
        const path = 'M' + (i*.7+part) + ' 0 Q' + (i*1.4) + ' 40 ' + i + ' 105';
        stroke(path, i%3 ? '#271f2247' : '#fbecdb5c', 1.3);
      }
    }
    c.restore();
  }
  const atlas = new T.CanvasTexture(canvas);
  atlas.name = 'TonPlayGram · spectator portraits and outfits';
  atlas.flipY = false;
  return atlas;
}
