import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Five stars, gilded seams and red enamel from the original Tirana festival
// lights. Build the faces in one vertex-coloured batch so Turi and the
// crowd can share the existing instanced Nova draw, with no texture upload.
export const starStart = .272;
export const starSpacing = .105;
export const starCount = 5;

export function festivalStick(add: (part:T.BufferGeometry, color:number, x:number, y:number, z:number)=>void) {
  const brass = 0xfbb448, crimson = 0xbe1427, cherry = 0x620f26;
  const collar = (z:number, length:number, width:number, shade:number) =>
    add(new RoundedBoxGeometry(width,width,length,1,.011),shade,0,0,-z);
  collar(.01,.437,.043,cherry);
  for (let i=0;i<12;i++) {
    const z = -.184 + .034*i;
    add(new T.CylinderGeometry(.026,.026,.014,8).rotateX(Math.PI/2), i%3 ? crimson : brass,0,0,-z);
  }
  collar(.484,.544,.104,crimson);
  for (const z of [.208,.232,.742,.766]) collar(z,.014,.11,brass);
  const star = new T.Shape();
  for (let i=0;i<10;i++) {
    const a = Math.PI*i/5, r = i%2 ? .017 : .036;
    if (!i) star.moveTo(0,r);
    else star.lineTo(Math.sin(a)*r,Math.cos(a)*r);
  }
  star.closePath();
  for (let side=0;side<4;side++) {
    const angle = side*Math.PI/2;
    const rotate = (g:T.BufferGeometry) => g.rotateX(-Math.PI/2).translate(0,.053,0).rotateZ(angle);
    add(rotate(new T.BoxGeometry(.005,.489,.009).translate(-.043,0,-.009)),brass,0,0,-.484);
    for (let i=0;i<starCount;i++) {
      const z = starStart+i*starSpacing;
      add(rotate(new T.CircleGeometry(.039,16)),cherry,0,0,-z);
      add(rotate(new T.ShapeGeometry(star).translate(0,0,.001)),i%2 ? brass : 0xffeed1,0,0,-z);
    }
  }
  add(new T.OctahedronGeometry(.068),0xff5220,0,0,-.757);
  add(new T.OctahedronGeometry(.039),brass,0,0,.209);
}
