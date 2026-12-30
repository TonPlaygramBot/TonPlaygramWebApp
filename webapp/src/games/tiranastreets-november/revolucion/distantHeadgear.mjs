import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// A person's proportions must survive both a borrowed rig and a switch to
// the shared distant mesh. Do not resize the underlying skeleton or player.
export function hoodedScale(out,id,row) {
  const width=.95+.023*((row*3)%7);
  return out.set(width,.96+.015*(id%7),width);
}

// A second strip in the distant palette selects the parts of the headgear.
// Alpha-tested, constant UVs keep the existing opaque draws and pose atlas.
// The skinned actors' materials and the player's models are never edited.
const paint = [0x171d27,0x324157,0x36a3f7,0x9deeff,0x55ebc7,0xffc419,0xffb80b,0x222329];
const hat = 5;
export function distantOutfit(source, role='marcher') {
  const outfit=source.clone();
  const pixels=new Uint8Array(8*2*4);
  const image=source.map?.image;
  if (image?.width===8 && image.data) {
    const start=32*Math.floor(image.height/2);
    pixels.set(image.data.subarray(start,start+32),32);
  } else pixels.fill(255,32);
  // The close-up hood tucks the hair away. Hide the same palette slot
  // here so a coarse hair triangle cannot stick through the peak.
  const dark=role==='front' || role==='hood';
  if (dark) pixels[32+3*4+3]=0;
  const palette=dark ? [0x18191e,0x252731,0x7c9ecb,0xd0afaa,0x3b3b44,0x202127,0x26282c,0x222329] : paint;
  palette.forEach((rgb,i)=>{
    // Reuse the dome as the rounded top of the hood, omitting the brim.
    const show=dark ? role==='front' || i!==hat+1 : role==='marcher' && i<hat;
    pixels.set([rgb>>16,rgb>>8 & 255,rgb & 255,show ? 255 : 0],4*i);
  });
  outfit.map=new T.DataTexture(pixels,8,2);
  outfit.map.colorSpace=T.SRGBColorSpace;
  outfit.map.needsUpdate=true;
  outfit.alphaTest=.5;
  return outfit;
}

// Metres relative to the same Head bone as the full-size models. Bake this
// small silhouette through all the walking, chanting and gesture keys once.
export function distantHeadgear() {
  const pieces=[];
  function add(g,colour) {
    const uv=g.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setXY(i,(colour+.5)/8,.25);
    pieces.push(g);
  }
  // Rubber seal and two angled cartridge faces.
  add(new T.CylinderGeometry(.083,.057,.104,6).scale(1,1,.79).translate(0,.035,.122),1);
  for (const side of [-1,1]) {
    const angle=.58*side;
    add(new T.CylinderGeometry(.036,.038,.041,6).rotateX(Math.PI/2)
      .rotateY(angle).translate(side*.076,.016,.147),0);
    add(new T.CircleGeometry(.031,6).rotateY(angle).translate(side*.088,.016,.165),4);
  }
  // Wrap the lens over the temples, with a single sky reflection.
  add(new T.CylinderGeometry(.126,.126,.071,8,1,true).scale(1,1,1.26).translate(0,.113,.006),0);
  for (const [y,h,colour] of [[.113,.059,2],[.123,.012,3]]) {
    const r=colour===2 ? .132 : .134;
    add(new T.CylinderGeometry(r,r,h,6,1,true,-1.04,2.08).scale(1,1,1.29).translate(0,y,.008),colour);
  }
  // Golden dome with a projecting peak over a dark raised hood.
  add(new T.SphereGeometry(1,8,3,0,2*Math.PI,0,Math.PI/2)
    .scale(.147,.14,.174).translate(0,.201,-.018),hat);
  add(new T.CylinderGeometry(.163,.165,.019,8).scale(1,1,1.25).translate(0,.194,.006),hat+1);
  add(new T.CylinderGeometry(.135,.102,.25,8,1,true).scale(1,1,1.16).translate(0,.082,-.013),hat+2);
  const geometry=mergeGeometries(pieces);
  for(const piece of pieces) piece.dispose();
  return geometry;
}
