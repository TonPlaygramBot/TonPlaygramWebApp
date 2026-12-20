import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const up=new T.Vector3(0,1,0);
const maxVisits=4, drops=34;

// A squeeze bottle with a bent spout. The opening is at (0,.122,.069)
// relative to the grip. Share both bottle and stream across all four carers.
function bottleBody() {
  const parts=/** @type {T.BufferGeometry[]} */ ([]);
  /** @param {T.BufferGeometry} part @param {number} hex */
  function paint(part,hex) {
    const colour=new T.Color(hex);
    const rgb=new T.BufferAttribute(new Float32Array(part.attributes.position.count*3),3);
    for(let i=0;i<rgb.count;i++) rgb.setXYZ(i,colour.r,colour.g,colour.b);
    part.deleteAttribute('uv');
    part.setAttribute('color',rgb);
    parts.push(part);
  }
  paint(new T.LatheGeometry([[0,-.085],[.032,-.085],[.036,-.077],[.036,.061],
    [.034,.071],[.016,.083],[.016,.09]].map(([x,y])=>new T.Vector2(x,y)),14),0xe0fbff);
  paint(new T.CylinderGeometry(.0365,.0365,.052,14).translate(0,-.027,0),0x1b9ebc);
  for(const band of [-.07,.048]) paint(new T.CylinderGeometry(.0365,.0365,.006,14).translate(0,band,0),0x53d5dc);
  paint(new T.CylinderGeometry(.02,.02,.018,12).translate(0,.09,0),0x145693);
  const tube=new T.CatmullRomCurve3([new T.Vector3(0,.098,0),new T.Vector3(0,.118,.004),
    new T.Vector3(0,.122,.029),new T.Vector3(0,.122,.069)]);
  paint(new T.TubeGeometry(tube,8,.008,7,false),0xf3fcff);
  const body=mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return body;
}

/** @param {T.Group} scene */
export function createSalineSpray(scene) {
  const bottles=new T.InstancedMesh(bottleBody(),new T.MeshStandardMaterial({vertexColors:true,roughness:.46}),maxVisits);
  const water=new T.InstancedMesh(new T.SphereGeometry(1,6,4),
    new T.MeshBasicMaterial({color:0xbcefff,transparent:true,opacity:.79,depthWrite:false,toneMapped:false}),maxVisits*drops);
  bottles.name='Shamikuqet · serum fiziologjik';
  water.name='Shamikuqet · shpëlarje';
  water.renderOrder=3;
  for(const m of [bottles,water]) {
    m.frustumCulled=m.visible=false;
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    m.count=0;
    scene.add(m);
  }
  const grip=new T.Vector3(),spout=new T.Vector3(),point=new T.Vector3();
  const rotation=new T.Quaternion(),scale=new T.Vector3(),basis=new T.Matrix4(),matrix=new T.Matrix4();
  function hide() {
    bottles.visible=water.visible=false;
    bottles.count=water.count=0;
  }
  // The patient and helper can be sorted in either order. Read the actual
  // wrist only after both skeletons have finished this frame's IK pass.
  /** @param {T.Object3D} wrist @param {T.Vector3} eye @param {number} elapsed @param {boolean} calm */
  function draw(wrist,eye,elapsed,calm) {
    if (elapsed<=0 || bottles.count===maxVisits) return;
    scene.worldToLocal(wrist.localToWorld(grip.set(-.045,.079,0)));
    const distance=eye.distanceTo(grip);
    if (distance<.01 || distance>1.8) return;
    const lift=T.MathUtils.smoothstep(elapsed,0,.2);
    basis.lookAt(eye,grip,up);
    rotation.setFromRotationMatrix(basis);
    // Aim the bent tip rather than the bottle centre at the face.
    rotation.multiply(pitch.setFromAxisAngle(right,Math.asin(Math.min(.62,.122/distance))));
    const age=elapsed-.2;
    scale.set(1,1,calm ? 1 : 1-.08*lift*(.5+.5*Math.sin(age*17)));
    bottles.setMatrixAt(bottles.count++,matrix.compose(grip,rotation,scale));
    bottles.visible=true;
    bottles.instanceMatrix.needsUpdate=true;
    if (age<=0 || age>=.9 || distance<.17) return;
    spout.set(0,.122,.069).applyMatrix4(matrix);
    const life=calm ? .5 : age;
    const length=spout.distanceTo(eye);
    const speed=5.4;
    for(let i=0;i<drops;i++) {
      const splash=i>=24;
      const t=(i*.618034+life*speed)%1;
      if(life*speed<t+(splash?1:0)) continue;
      const angle=i*2.39996;
      const spread=splash ? .075*t : .005+.019*t*t;
      // A continuous core separates into beads, then runs down the face.
      point.copy(spout).lerp(eye,splash ? 1-.16*t : t);
      point.x+=Math.cos(angle)*spread;
      point.z+=Math.sin(angle)*spread;
      point.y+=splash ? .045*t-.22*t*t : .09*t*(1-t)+Math.sin(2*angle)*spread;
      const size=.004+.0035*(.5+.5*Math.sin(i*8));
      if (splash) scale.set(size,size*(1+t*1.2),size);
      else scale.set(size,size,Math.max(size,length*(.015+.018*(1-t))));
      water.setMatrixAt(water.count++,matrix.compose(point,rotation,scale));
    }
    water.visible=water.count>0;
    water.instanceMatrix.needsUpdate=true;
  }
  const pitch=new T.Quaternion(),right=new T.Vector3(1,0,0);
  function dispose() {
    for (const m of [water,bottles]) {
      m.removeFromParent();
      m.geometry.dispose();
      m.material.dispose();
      m.dispose();
    }
  }
  return {draw,hide,dispose};
}
