// Offline only. Pass a directory containing the four Poly Haven 1k Radiance
// files documented in tirana-environment/CAREER-SKIES.md.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {RGBELoader} from 'three/examples/jsm/loaders/RGBELoader.js';
import {FloatType} from 'three';

const sources=['kloofendal_43d_clear_puresky','kloofendal_48d_partly_cloudy_puresky',
  'kloofendal_overcast_puresky','qwantani_night_puresky'];
const w=256,h=64,bytes=new Uint8Array(w*h*4);
for (const [channel,source] of sources.entries()) {
  const file=readFileSync(join(process.argv[2],source+'.hdr'));
  const {width,height,data}=new RGBELoader().setDataType(FloatType).parse(
    file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength));
  if (width!==1024 || height!==512 || data.length!==width*height*4) throw Error('Expected 1k RGBE panorama');
  // Upper hemisphere only. Integrate linear radiance, then normalize to
  // median exposure. Orient the bright side towards the game sun.
  const atlas=new Float32Array(w*h);
  let peak=0;
  for (let y=0;y<h;y++) for(let x=0;x<w;x++){
    let energy=0;
    for(let j=0;j<4;j++)for(let k=0;k<4;k++){
      const i=4*((4*y+j)*width+x*4+k);
      energy+=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2];
    }
    const n=y*w+x;
    atlas[n]=energy/16;
    if (atlas[n]>atlas[peak])peak=n;
  }
  const median=atlas.slice().sort()[atlas.length>>1];
  if (!(median>0)) throw Error('Invalid exposure');
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const lum=atlas[y*w+(x+peak+w/2)%w]/median;
    // Store 12 stops per climate channel. Decode after filtering in GLSL.
    bytes[4*(y*w+x)+channel]=Math.max(0,Math.min(255,Math.round(127.5+Math.log2(lum)*21.25)));
  }
  console.log(source,createHash('sha256').update(file).digest('hex'));
}
writeFileSync(process.argv[3]??new URL('../src/games/tirana-environment/careerSkies.bin',import.meta.url),bytes);
