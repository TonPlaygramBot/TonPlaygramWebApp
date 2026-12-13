import * as THREE from 'three';

/** @param {number[]} colors */
export function marchPalette(colors, dark=false) {
  // The shared palette retains its original columns. A small vertical
  // ramp lets the bind-pose vertices carry soft seams and contact shadows.
  // The distant crowd atlas samples the unshaded centre row as before.
  const height=33;
  const pixels = new Uint8Array(colors.length*height*4);
  for (let row=0;row<height;row++) {
    const light=dark ? .49+1.02*row/(height-1) : .64+.72*row/(height-1);
    colors.forEach((c,i)=>{
      const offset=(row*colors.length+i)*4;
      for (let k=0;k<3;k++) pixels[offset+k]=Math.min(255,Math.round((c>>(16-8*k)&255)*light));
      // Upper rows of the eye column carry the whites of the eyes. The
      // centre texel is unchanged for instanced distant bodies.
      if (!dark && i===6 && row>16) for (let k=0;k<3;k++) {
        pixels[offset+k]=Math.round(THREE.MathUtils.lerp(pixels[offset+k],235,(row-16)/16));
      }
      pixels[offset+3]=255;
    });
  }
  const map = new THREE.DataTexture(pixels, colors.length, height);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;
  return new THREE.MeshPhongMaterial({map, shininess:dark ? 6 : 14, specular:dark ? 0x0b0b0d : 0x10131a});
}

export function frontRowPalette() {
  // The shared distant pose atlas samples only the centre row. Its exposed
  // skin column now reads as black knit at the wrists and neck, and the
  // two eye patches carry the cool reflection of the ski goggles.
  const fabric = marchPalette([0x202126,0x22232a,0x181a1f,0x17161b,0x272931,0x27272a,0x5184ae,0x252529],true);
  fabric.name='Marcher · black cotton';
  return fabric;
}
