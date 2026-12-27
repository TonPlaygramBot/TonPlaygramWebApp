import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Shared by the left wrist solver and the flexible end of the hose.
// Lift on alignment, then brace and sweep on the accepted spray clock.
/** @param {T.Vector3} out */
export function extinguisherGrip(out,aim=0,spray=0,calm=false) {
  if (calm) return out.set(-.22,1.22,-.51);
  const ready=T.MathUtils.smoothstep(aim,0,.38);
  const flow=T.MathUtils.smoothstep(spray,0,.11);
  const brace=flow*Math.exp(-spray*5);
  return out.set(-.22+.071*flow*Math.sin(5.4*spray),
    1.026+ready*.194+.023*flow*Math.sin(8*spray)+.039*brace,
    -.364-ready*.146+.064*brace);
}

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
  // Front gauge, brass bezel, pressure needle and the hose ferrule.
  part(new T.CylinderGeometry(.038,.038,.035,12).rotateX(Math.PI/2),0xb99354,.24,1.092,-.411);
  part(new T.CylinderGeometry(.03,.03,.005,12).rotateX(Math.PI/2),0xf8f4e7,.24,1.092,-.43);
  part(new T.BoxGeometry(.005,.034,.004).rotateZ(-.58),black,.24,1.092,-.434);
  part(new T.CylinderGeometry(.025,.025,.059,10).rotateZ(Math.PI/2),steel,.19,1.095,-.363);
  const count=()=>pieces.reduce((n,p)=>n+p.attributes.position.count,0);
  const hose=count();
  const curve=new T.CatmullRomCurve3([
    new T.Vector3(.17,1.095,-.363),new T.Vector3(.092,.94,-.51),
    new T.Vector3(-.16,.955,-.45),new T.Vector3(-.22,1.22,-.49)
  ]);
  part(new T.TubeGeometry(curve,14,.018,6,false),black);
  const nozzle=count();
  part(new T.CylinderGeometry(.033,.033,.18,10).rotateX(Math.PI/2),steel,-.22,1.22,-.55);
  part(new T.CylinderGeometry(.029,.062,.135,12).rotateX(Math.PI/2),black,-.22,1.22,-.6675);
  part(new T.CylinderGeometry(.037,.037,.085,10).rotateX(Math.PI/2),black,-.22,1.22,-.51);
  part(new T.CylinderGeometry(.045,.045,.019,12).rotateX(Math.PI/2),0xdca435,-.22,1.22,-.626);
  part(new T.CylinderGeometry(.05,.05,.003,12).rotateX(Math.PI/2),0x0c1013,-.22,1.22,-.735);
  const g=mergeGeometries(pieces);
  for (const p of pieces) p.dispose();
  const positions=g.getAttribute('position'), normals=g.getAttribute('normal');
  const rest=positions.clone(), normal=normals.clone();
  positions.setUsage(T.DynamicDrawUsage);
  normals.setUsage(T.DynamicDrawUsage);
  const grip=new T.Vector3(-.22,1.22,-.51), v=new T.Vector3();
  const tip=new T.Vector3(), direction=new T.Vector3(0,0,-1), rotation=new T.Quaternion();
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.55,metalness:.17}));
  mesh.frustumCulled=false;
  /** @param {T.Vector3} hand @param {T.Vector3} forward */
  function point(hand,forward) {
    rotation.setFromUnitVectors(direction,forward);
    // The upper hose follows the wrist. The ferrule stays on the valve.
    for (let i=hose;i<positions.count;i++) {
      v.fromBufferAttribute(rest,i);
      if (i<nozzle) {
        const weight=T.MathUtils.smoothstep(-v.x,.015,.194);
        v.x+=(hand.x-grip.x)*weight;
        v.y+=(hand.y-grip.y)*weight;
        v.z+=(hand.z-grip.z)*weight;
      } else v.sub(grip).applyQuaternion(rotation).add(hand);
      positions.setXYZ(i,v.x,v.y,v.z);
      if (i>=nozzle) {
        v.fromBufferAttribute(normal,i).applyQuaternion(rotation);
        normals.setXYZ(i,v.x,v.y,v.z);
      }
    }
    positions.needsUpdate=normals.needsUpdate=true;
    return tip.copy(hand).addScaledVector(forward,.225);
  }
  return {mesh,point};
}

/** @param {T.Group} scene */
export function createFireKit(scene) {
  const {mesh:body,point}=canister();
  body.name='FNSH · extinguisher';
  const mist=new T.InstancedMesh(new T.PlaneGeometry(),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 p;
      void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;
      void main(){
        float rim=max(0.,1.-dot(p,p));
        float drift=sin(p.x*4.+p.y*3.)*sin(p.y*5.-p.x*3.);
        float k=clamp(rim*(1.+.12*drift),0.,1.);
        gl_FragColor=vec4(mix(vec3(.73,.81,.89),vec3(.98,.99,1.),k),k*k*.56);
      }`
  }),38);
  mist.name='FNSH · extinguisher spray';
  // Composite the foam over the halo, while walls and bodies still occlude it.
  mist.renderOrder=4;
  mist.frustumCulled=false;
  mist.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const origin=new T.Vector3(),pos=new T.Vector3(),scale=new T.Vector3(),matrix=new T.Matrix4();
  const hand=new T.Vector3(), goal=new T.Vector3(), forward=new T.Vector3();
  const inverse=new T.Quaternion(), side=new T.Vector3(), up=new T.Vector3(), axis=new T.Vector3();
  const rest=new T.Vector3(0,0,-1);
  scene.add(body,mist);
  function hide() { body.visible=mist.visible=false; mist.count=0; }
  hide();
  return {
    hide,
    /** @param {T.Group} rig @param {{x:number,z:number}} target @param {number} spray
     * @param {T.Camera} camera @param {boolean} calm */
    draw(rig, target, spray, camera, calm, aim=.38, vehicle=false) {
      hide();
      body.position.copy(rig.position);
      body.quaternion.copy(rig.quaternion);
      body.visible=true;
      const time=calm ? 0 : spray;
      const sweep=Math.sin(time*5.4)*(vehicle ? .34 : .155);
      extinguisherGrip(hand,aim,spray,calm);
      side.set(1,0,0).applyQuaternion(body.quaternion);
      goal.set(target.x,body.position.y+(vehicle ? .81 : 1.04)+.075*Math.sin(time*8),target.z)
        .addScaledVector(side,sweep);
      inverse.copy(body.quaternion).invert();
      forward.copy(goal).sub(body.position).applyQuaternion(inverse).sub(hand).normalize();
      const raise=calm ? 0 : T.MathUtils.smoothstep(aim,0,.38);
      forward.lerp(rest,1-raise).normalize();
      origin.copy(point(hand,forward)).applyQuaternion(body.quaternion).add(body.position);
      if (!(spray>0)) return;
      axis.subVectors(goal,origin).normalize();
      side.set(-axis.z,0,axis.x).normalize();
      up.crossVectors(side,axis);
      // The first particle stays pinned to the mouth. A dense jet opens
      // into a broad cone, then rebounds off the actual panel or uniform.
      const front=calm ? 1 : Math.min(1,spray/.2);
      for (let i=0;i<30;i++) {
        const u=i ? (i*.618034+time*3.4)%1 : 0;
        if(u>front) continue;
        // De-correlate axial spacing and azimuth so the stream does
        // not twist into a single helix when viewed side-on.
        const cone=u*u*.173, angle=i*i*1.79+time*3.4;
        pos.lerpVectors(origin,goal,u)
          .addScaledVector(side,cone*Math.cos(angle))
          .addScaledVector(up,cone*Math.sin(angle)+.045*u*(1-u));
        scale.setScalar(.074+.36*u);
        mist.setMatrixAt(mist.count++,matrix.compose(pos,camera.quaternion,scale));
      }
      if (front>=1) for(let i=0;i<8;i++) {
        const u=(i*.618034+time*1.7)%1;
        const width=Math.sin(Math.PI*u)*(vehicle ? .62 : .44);
        pos.copy(goal).addScaledVector(side,.34*u*Math.cos(2.4*i))
          .addScaledVector(up,u*(.24+.22*Math.sin(2.4*i)))
          .addScaledVector(axis,-.23*u);
        scale.setScalar(width);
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
