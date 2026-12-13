import * as THREE from 'three';
import { motifs, markLifetime, markInterval, type startStreetKit } from './streetKit.mjs';

// Each floor rosette and its short lift of coloured glints share one draw.
// A full run can contain at most one new mark per 1.5 seconds.
const tau = 2 * Math.PI;
const petals = Math.max(...Object.values(motifs).map(m=>m.sides));
const capacity = Math.ceil(markLifetime/markInterval) * petals * 3;

export function createStreetMarks() {
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(capacity*12),3).setUsage(THREE.DynamicDrawUsage);
  const colours = new THREE.BufferAttribute(new Float32Array(capacity*16),4).setUsage(THREE.DynamicDrawUsage);
  const indices = [];
  for (let i=0; i<capacity*4; i+=4) indices.push(i,i+1,i+2,i,i+2,i+3);
  geometry.setAttribute('position',positions);
  geometry.setAttribute('color',colours);
  geometry.setIndex(indices);
  const material = new THREE.MeshBasicMaterial({
    side:THREE.DoubleSide, transparent:true, vertexColors:true, depthWrite:false,
    polygonOffset:true, polygonOffsetFactor:-2, toneMapped:false
  });
  material.forceSinglePass = true;
  const mesh = new THREE.Mesh(geometry,material);
  mesh.name = 'Gjurmët e Tiranës';
  mesh.frustumCulled = false;
  const colour = new THREE.Color();
  let i = 0;
  function diamond(x:number,y:number,z:number,c:number,s:number,r:number,w:number,h:number,alpha:number) {
    positions.setXYZ(i,  x+c*r,y+h,z+s*r);
    positions.setXYZ(i+1,x-s*w,y,z+c*w);
    positions.setXYZ(i+2,x-c*r,y-h,z-s*r);
    positions.setXYZ(i+3,x+s*w,y,z-c*w);
    for (let j=0; j<4; j++) colours.setXYZW(i++,colour.r,colour.g,colour.b,alpha);
  }
  function update(bag:ReturnType<typeof startStreetKit>,time:number,calm:boolean) {
    i=0;
    for (const mark of bag.marks) {
      const age = time-mark.time;
      if (age>=markLifetime || i>=capacity*4) continue;
      const {sides,colour:tint} = motifs[mark.kind];
      colour.set(tint);
      const alpha = Math.min(1,markLifetime-age);
      const radius = calm ? 1 : .7+.3*Math.min(1,age*3);
      const y = mark.y+.038;
      for (let j=0;j<sides;j++) {
        const angle=mark.yaw+j*tau/sides, c=Math.cos(angle), s=Math.sin(angle);
        diamond(mark.x+c*.63*radius,y,mark.z+s*.63*radius,c,s,.29,.46/sides,0,alpha*.94);
        diamond(mark.x+c*radius,y,mark.z+s*radius,c,s,.042,.06,0,alpha);
        if (!calm && age<1.2) {
          const u=age/1.2, lift=mark.kind==='nova' ? 3 : 1.5;
          diamond(mark.x+c*radius,y+u*lift*(.6+.4*(j%2)),mark.z+s*radius,c,s,0,.04,.085,1-u);
        }
      }
    }
    mesh.visible=i>0;
    geometry.setDrawRange(0,i/4*6);
    positions.needsUpdate=colours.needsUpdate=true;
  }
  return {mesh,update,dispose(){mesh.removeFromParent();geometry.dispose();material.dispose();}};
}
