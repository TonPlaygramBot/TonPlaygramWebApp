import * as THREE from 'three';

// The sealed glass exhibit stays on the pavement. Build its opening flourish
// around the copper halo, with a soft reflection and two fans of golden petals.
export function createFlameFestival() {
  const group = new THREE.Group();
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.6,2.6).rotateX(-Math.PI/2),
    new THREE.ShaderMaterial({
      transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, toneMapped:false,
      uniforms: {ring:{value:0}, light:{value:0}},
      vertexShader:`varying vec2 p;
        void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 p;
        uniform float ring, light;
        void main(){
          float d=length(p);
          float petals=cos(16.*atan(p.y,p.x)+d*3.);
          float w=d-ring-.023*petals;
          float edge=exp(-w*w*1024.);
          float amber=exp(-d*4.)+edge*.85 + max(0.,petals)*.21*exp(-w*w*18.);
          gl_FragColor=vec4(1.,.34+edge*.29,.047,light*amber);
        }`
    }));
  glow.position.y = .014;
  glow.renderOrder = 1;
  const petals = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),
    new THREE.MeshBasicMaterial({ transparent:true, depthWrite:false, toneMapped:false }),104);
  petals.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  petals.frustumCulled = false;
  petals.renderOrder = 2;
  const tint = new THREE.Color();
  for (let i=0; i<petals.count; i++) {
    petals.setColorAt(i,tint.setHex([0xff6019,0xffbd32,0xffef9f,0xff942e,0xffd14d][i%5]));
  }
  group.add(glow,petals);
  const flake = new THREE.Object3D();
  function update(at: THREE.Vector3, age: number, reduced: boolean) {
    group.visible = age >= 0 && age < 2.36;
    if (!group.visible) return;
    group.position.copy(at);
    const u = Math.min(1,age/.84);
    glow.material.uniforms.ring.value = reduced ? .42 : .08 + .67*(1-(1-u)**3);
    glow.material.uniforms.light.value = (reduced ? .31 : .91 + .42*Math.exp(-age*4)) *
      (1-THREE.MathUtils.smoothstep(age,.33,2.36));
    petals.visible = !reduced && age < 1.8;
    if (!petals.visible) return;
    for (let i=0; i<petals.count; i++) {
      const early = i < 52;
      const t = Math.min(1,Math.max(0,(age - (early ? 0 : .26) - .011*(i%9)) / (.96+.032*(i%15))));
      const a = i*2.4 + (early ? 1 : -1)*t*1.6;
      const r = (early ? .09 : .17) + (1-(1-t)**2)*(.21+.047*(i%11));
      const y = (.62+(i%17)*.036)*4*t*(1-t);
      const size = (.007+.0019*(i%7)) * THREE.MathUtils.smoothstep(t,0,.045) * (1-THREE.MathUtils.smoothstep(t,.6,1));
      flake.position.set(Math.cos(a)*r+.07*t, y+.018,Math.sin(a)*r*.74);
      flake.rotation.set(t*7+i,a,Math.sin(a)*(2*t-1));
      flake.scale.set(size, size*(1.82+1.4*Math.abs(2*t-1)), size*.57);
      flake.updateMatrix();
      petals.setMatrixAt(i,flake.matrix);
    }
    petals.instanceMatrix.needsUpdate = true;
  }
  return {group,update};
}
