import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// The right hand grips the carry bar. A curved hose reaches the nozzle
// in the left hand. All parts share a single vertex-coloured draw.
function canister() {
  /** @type {T.BufferGeometry[]} */
  const pieces=[];
  /** @param {T.BufferGeometry} g @param {number} paint */
  function part(g,paint,x=0,y=0,z=0) {
    const shape=g.index ? g.toNonIndexed() : g;
    if (shape!==g) g.dispose();
    shape.deleteAttribute('uv');
    const color=new T.Color(paint);
    const rgb=new T.BufferAttribute(new Float32Array(shape.attributes.position.count*3),3);
    for(let i=0;i<rgb.count;i++) rgb.setXYZ(i,color.r,color.g,color.b);
    shape.setAttribute('color',rgb);
    pieces.push(shape.translate(x,y,z));
  }
  const red=0xe63724, steel=0xb9c5ce, black=0x1b2229;
  part(new T.CylinderGeometry(.102,.102,.426,16),red,.24,.815,-.36);
  part(new T.SphereGeometry(.102,16,8).scale(1,.65,1),red,.24,1.024,-.36);
  part(new T.CylinderGeometry(.104,.104,.123,16),0xf6efdc,.24,.877,-.36);
  part(new T.BoxGeometry(.063,.067,.012),red,.24,.877,-.461);
  part(new T.CylinderGeometry(.105,.1,.04,16),black,.24,.607,-.36);
  part(new T.CylinderGeometry(.033,.033,.088,10),steel,.24,1.093,-.36);
  part(new T.BoxGeometry(.061,.035,.177),black,.24,1.13,-.36);
  part(new T.BoxGeometry(.045,.017,.15).rotateX(-.13),red,.24,1.16,-.36);
  const curve=new T.CatmullRomCurve3([
    new T.Vector3(.234,1.095,-.396),new T.Vector3(.092,.94,-.51),
    new T.Vector3(-.16,.955,-.45),new T.Vector3(-.22,1.22,-.49)
  ]);
  part(new T.TubeGeometry(curve,14,.018,6,false),black);
  part(new T.CylinderGeometry(.033,.033,.18,10).rotateX(Math.PI/2),steel,-.22,1.22,-.55);
  part(new T.CylinderGeometry(.029,.062,.135,12).rotateX(Math.PI/2),black,-.22,1.22,-.6675);
  const g=mergeGeometries(pieces);
  for (const p of pieces) p.dispose();
  return new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.55,metalness:.17}));
}

/** @param {T.Group} scene */
export function createFireKit(scene) {
  const body=canister();
  body.name='FNSH · extinguisher';
  const mist=new T.InstancedMesh(new T.PlaneGeometry(),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 p;
      void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;
      void main(){float k=max(0.,1.-dot(p,p));gl_FragColor=vec4(.89,.95,1.,k*k*.52);}`
  }),38);
  mist.name='FNSH · extinguisher spray';
  // Composite the foam over the halo, while walls and bodies still occlude it.
  mist.renderOrder=4;
  mist.frustumCulled=false;
  mist.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const origin=new T.Vector3(),pos=new T.Vector3(),scale=new T.Vector3(),matrix=new T.Matrix4();
  scene.add(body,mist);
  function hide() { body.visible=mist.visible=false; mist.count=0; }
  hide();
  return {
    hide,
    /** @param {T.Group} rig @param {{x:number,z:number}} target @param {number} spray
     * @param {T.Camera} camera @param {boolean} calm */
    draw(rig, target, spray, camera, calm) {
      body.position.copy(rig.position);
      body.quaternion.copy(rig.quaternion);
      body.visible=true;
      if (!spray) return;
      origin.set(-.22,1.22,-.735).applyQuaternion(body.quaternion).add(body.position);
      const time=calm ? 0 : spray;
      for (let i=0;i<mist.instanceMatrix.count;i++) {
        const u=(i*.618034+time*2.65)%1;
        if(!calm && u>spray*4.8) continue;
        const cone=u*u*.249, angle=i*2.37+time;
        pos.set(target.x,body.position.y+1.04,target.z).lerp(origin,1-u);
        pos.x+=cone*Math.cos(angle);
        pos.y+=cone*Math.sin(angle)+.053*Math.sin(Math.PI*u);
        pos.z+=cone*Math.cos(angle*2.31);
        scale.setScalar(.092+.51*u);
        mist.setMatrixAt(mist.count++,matrix.compose(pos,camera.quaternion,scale));
      }
      mist.visible=mist.count>0;
      mist.instanceMatrix.needsUpdate=true;
    },
    dispose() {
      scene.remove(body,mist);
      body.geometry.dispose();
      body.material.dispose();
      mist.dispose();
      mist.geometry.dispose();
      mist.material.dispose();
    }
  };
}
