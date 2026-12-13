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
    const smile = [1, 3, 0, 2, 2, 0, 4, 1][style];
    const beard = style === 2 || style === 5;
    const specs = style === 3 || style === 5;
    const arch = [17, 14, 21, 16, 18, 21, 17, 15][style];
    const gaze = [1, -1, 0, 0, -1, 1, 0, 0][style];
    shade(0, 0, 57, 23, '#30181586');
    shade(-8, 14, 21, 11, '#fff3e52d');
    shade(0, 60, 13, 21, '#77372748');
    shade(0, 80, 16, 5, '#5b363867');
    shade(1, 88, 12, 6, '#fff7ea5a');
    if (beard) {
      c.fillStyle = style === 5 ? '#21191ac7' : '#34253367';
      c.fill(new Path2D('M-50 19 Q-36 66 -21 69 Q0 65 21 69 Q36 66 50 19 L50 100 H-50Z'));
      for (let x=-36;x<38;x+=3) {
        stroke('M'+x+' '+(79 - .02*x*x + 4*Math.sin(x*3))+' l'+(-.051*x)+' 6', '#18161d56', 1.2);
      }
    }
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      shade(43, 24, 18, 22, '#56372d71');
      shade(34, 53, 18, 16, '#de675d55');
      shade(27, 46, 12, 5, '#fff8ee4a');
      shade(28, 70, 11, 13, '#4a2b2d45');
      shade(17, 32, 20, 13, '#4d272481');
      shade(20, 39, 16, 5, '#652f2749');
      shade(8, 48, 6, 11, '#6a393238');
      // Lid, iris, pupil and a small reflected arena light.
      c.fillStyle = '#f1e9e2';
      c.fill(new Path2D('M9 35 Q17 28 28 33 Q21 38 9 35'));
      const iris=18+side*gaze;
      oval(iris, 33.7, 3.6, 3.17, style % 3 ? '#685143' : '#66777b');
      oval(iris, 33.8, 2.14, 2.53, '#19181d');
      oval(iris-side, 32.9, .93, .97, 'white');
      stroke('M9 35 Q17 28 29 33', '#37252a', style % 2 ? 1.45 : 1.04);
      stroke('M10 31 Q16 26 27 30', '#74504d96', .85);
      stroke('M13 37 Q22 40 29 34', '#f4e3d750', .83);
      c.fillStyle = style % 2 ? '#52392ed9' : '#352d29d9';
      c.fill(new Path2D('M7 23 Q23 '+arch+' 32 24 Q25 '+(arch+5)+' 7 26Z'));
      if (specs) {
        stroke('M0 31 H5 C5 25 34 25 34 30 C34 47 6 48 5 31 M34 30 L46 25', '#22202a', style===3 ? 1.25 : 2.1);
        stroke('M9 31 L13 29', '#ffffffa0', 1.5);
      }
      if (style===5 || style===0) {
        stroke('M29 39 L34 41 M30 36 L36 37 M10 60 Q17 64 17 74', '#67443866', .94);
      }
      shade(9, 57, 7, 5, '#a96458a0');
      oval(5, 60, 2.8, 1.4, '#57322a');
      if (beard) stroke('M1 67 Q11 65 15 74', '#302429bd', 3);
      c.restore();
    }
    shade(-1, 48, 5, 14, '#ffe8df80');
    const corner=72-smile;
    const mouth = 'M-14 ' + corner + ' Q0 ' + (72+smile) + ' 14 ' + (corner-.6);
    c.fillStyle = style % 2 ? '#a8525bcd' : '#a86660bf';
    c.fill(new Path2D(mouth+' Q4 79 -4 76 Q-11 75 -14 '+corner+' Q-7 68 0 69 Q6 68 14 '+corner));
    stroke(mouth, '#46252a', 1.15);
    if (smile >= 3) stroke('M-9 72 Q0 75 9 72', '#f5e8de', 2.13);
    else stroke('M-5 74 Q0 75 4 74', '#fff1de50', 1.4);
  }

  function top(style) {
    shade(0, 2, 26, 20, '#161927e0');
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      shade(43, 30, 12, 57, '#171b2bc9');
      stroke('M44 18 Q38 34 41 63', '#4a4f5e8a', 1.5);
      stroke('M41 26 Q35 36 28 37', '#36343a45', 2);
      stroke('M41 26 Q35 34 28 36', '#f8f7ff50', 1);
      shade(23, 36, 21, 12, '#f2f4ff27');
      shade(31, 53, 11, 19, '#14122149');
      stroke('M38 57 Q34 65 18 69 M40 68 Q35 76 8 77', '#28263242', 2.3);
      stroke('M37 55 Q31 64 21 66 M39 66 Q30 74 11 75', '#eff4ff35', 1.6);
      stroke('M22 3 Q33 15 43 20', '#25293779', 1.6);
      stroke('M22 4 Q33 16 43 21', '#ffffff64', .94);
      if (style === 1) {
        // Open track jacket with a ribbed zip and contrasting undershirt.
        c.fillStyle = '#e8e8e8';
        c.fill(new Path2D('M0 0 H20 Q6 29 0 76Z'));
        stroke('M20 0 Q5 28 0 76 L0 100', '#1e2231', 2.8);
        stroke('M20 0 Q5 28 0 76 L0 100', '#f6f7fa', .79);
        stroke('M33 65 L20 84', '#474456', 2.5);
        stroke('M34 65 L21 84', '#e9e5de', .93);
        stroke('M19 0 Q20 13 30 23 M17 0 Q19 14 27 24', '#494c5b85', 1.1);
      } else if (style === 2) {
        for (let i=26; i<80; i+=16) stroke('M0 ' + i + ' q16 0 46 -4', '#525562ba', 5);
        stroke('M0 13 Q17 13 18 0', '#36394b', 1.76);
        stroke('M0 15 Q18 15 20 0', '#efeff0a1', 1.2);
      } else if (style === 0) {
        stroke('M22 0 L42 12 M29 0 L47 10', '#fdfdfd', 1.75);
        stroke('M20 0 Q19 15 0 18', '#666674', 4);
        stroke('M20 0 Q19 15 0 18', '#fafafa', 1.5);
      } else {
        stroke('M0 19 Q22 15 24 0', '#57596a', 6);
        stroke('M1 20 Q24 15 26 0', '#efedf153', 2);
        oval(10,17,1.67,1.33,'#23283a');
        stroke('M10 17 L11 '+(33+side*2), '#f5f7f7', 1.3);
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
      // The upper quarter is a watch strap used by a subset of spectators.
      c.fillStyle = '#262529';
      c.fillRect(-52, 2, 104, 13);
      oval(0,8,17,10,'#e9e2d9');
      oval(0,8,14,8,'#24283c');
      stroke('M-6 11 L0 8 V3','#f0f4fa',1.68);
      // Finger separations and creases follow the articulated hand.
      for (let x=-22;x<=22;x+=22) {
        stroke('M' + x + ' 67 l-2 29', '#472527a8', 2.42);
        stroke('M' + (x+5) + ' 69 l-2 25', '#ffffff54', 1.6);
      }
      stroke('M-34 39 Q0 43 34 38', '#68434a66', 1.5);
    } else if (tile === 15) {
      stroke('M-45 78 Q0 68 45 78 M0 0 V69', '#525561', 1.45);
      stroke('M-14 32 L0 54 L14 32 M-8 30 H8', '#f2f2f2', 4);
    } else {
      shade(0, 96, 58, 21, '#311d2085');
      shade(13, 33, 29, 22, '#ffeed535');
      for (let i=-53; i<55; i+=2) {
        const part = tile === 12 ? 29 : -18;
        const path = 'M' + (i*.7+part) + ' 0 Q' + (i*.91+8*Math.sin(i)) + ' 40 ' + i + ' 105';
        stroke(path, i%3 ? '#271f2233' : '#fbecdb35', i%5 ? 1.5 : 2.5);
      }
      stroke('M-47 64 Q3 38 35 54', '#fffbe916', 6);
    }
    c.restore();
  }
  const atlas = new T.CanvasTexture(canvas);
  atlas.name = 'TonPlayGram · spectator portraits and outfits';
  atlas.flipY = false;
  return atlas;
}
