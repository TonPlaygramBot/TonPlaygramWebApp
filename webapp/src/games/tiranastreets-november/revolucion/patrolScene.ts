import * as THREE from 'three';
import { patrolDelay } from './campaign.mjs';
import { vehicleZ } from './formation.mjs';

import { modelFractures } from './paneFracture';

// Two layers of turbulent, backlit smoke. Soft camera-facing edges keep
// the silhouettes continuous as the camera passes from side to front.
export function plume(noise: THREE.DataTexture, seed: number) {
  const time = { value: 0 }, heat = { value: 0 }, strength = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: { grain: {value:noise}, time, heat, strength, seed: { value:seed } },
    transparent:true, depthWrite:false, toneMapped:false,
    vertexShader:`
      varying vec2 p;
      void main(){
        p = vec2(uv.x * 2. - 1., uv.y);
        vec4 center = modelViewMatrix * vec4(0.,0.,0.,1.);
        center.xy += vec2(position.x,position.y);
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader:`
      varying vec2 p;
      uniform sampler2D grain;
      uniform float strength, heat, time, seed;
      float cloud(vec2 q) {
        return .54 * texture2D(grain,q).r + .27 * texture2D(grain,q*2.08).r
          + .13 * texture2D(grain,q*4.31).r + .06 * texture2D(grain,q*8.9).r;
      }
      void main() {
        float y = p.y;
        float x = p.x - .36*y*y - .08*sin(12.*y-time*2.+seed)*y;
        vec2 q = vec2(x,y*2.) * .057 + vec2(seed,-.03*time);
        float n = cloud(q);
        float m = cloud(q*1.95 + vec2(.47,-time*.021));
        float swirl = n + .46*m - .73;
        float edge = 1. - smoothstep(.68,1.,abs(p.x));
        edge *= smoothstep(0.,.055,y) * (1.-smoothstep(.54,1.,y));
        float smoke = smoothstep(-.07, .21, (.18 + y*.44) - abs(x + .25*swirl) + .66*swirl);
        smoke *= (.54 + .44*n)*smoothstep(.045,.32,y);
        float body = 1. - length(vec2((x+.11*swirl)*3.,y*(3.5-heat)));
        float fire = body + swirl*1.26 + (m-.5)*.56 - (1.-heat)*.88;
        float a = smoothstep(.025,.26,fire);
        vec3 flame = mix(vec3(.73,.025,.003), vec3(1.,.29,.016), smoothstep(.13,.54,fire));
        flame = mix(flame, vec3(1.,.86,.38), smoothstep(.48,.93,fire));
        vec3 ash = mix(vec3(.024,.021,.028), vec3(.32,.31,.33), clamp(1.18*n-.18,0.,1.));
        ash += vec3(.44,.082,.012)*heat*exp(-y*6.);
        float alpha = max(smoke,a) * edge * strength;
        if (alpha < .006) discard;
        gl_FragColor = vec4(mix(ash,flame,a),alpha);
        #include <colorspace_fragment>
      }`
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.4,4.9).translate(0,2.45,0),material);
  mesh.renderOrder = 2;
  return { mesh, time, heat, strength };
}

function makeUnit(car: THREE.Group, side: number, index: number) {
  const group = new THREE.Group();
  const glass = modelFractures(car,'glass','Patrol · glass chip');
  if (glass) {
    glass.staged.x*=side;
    group.add(glass.group);
  }
  group.add(car);
  const label = document.createElement('canvas');
  label.width = 512;
  label.height = 80;
  const ctx = label.getContext('2d')!;
  ctx.fillStyle = '#101c35';
  ctx.fillRect(0,0,512,80);
  ctx.fillStyle = index ? '#ffe4a7' : '#f3fcff';
  ctx.font = '900 65px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(index ? 'OPERACIONALJA' : 'FNSH',256,64,482);
  const map = new THREE.CanvasTexture(label);
  map.colorSpace = THREE.SRGBColorSpace;
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.18,.183),
    new THREE.MeshBasicMaterial({map,toneMapped:false}));
  plate.rotation.y = Math.PI;
  plate.position.set(0,.585,-2.082);
  group.add(plate);
  return { group, glass, side, marks:glass ? [glass.staged] : [] };
}

export function plumeNoise() {
  let seed = 931;
  const noise = new THREE.DataTexture(Uint8Array.from({length:128*128},
    () => (seed = Math.imul(seed,16807) >>> 0) >>> 24),128,128,THREE.RedFormat);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.magFilter = noise.minFilter = THREE.LinearFilter;
  noise.needsUpdate = true;
  return noise;
}

export function createPatrolScene(vehicle: () => THREE.Group, shadow: THREE.Mesh) {
  const group = new THREE.Group();
  const noise = plumeNoise();
  const units = [-1,1].map((side,i) => {
    const unit = makeUnit(vehicle(),side,i);
    const shade = shadow.clone();
    shade.position.y = .035;
    shade.scale.set(1.36,1,2.55);
    unit.group.add(shade);
    const wisps = [plume(noise,i*.34),plume(noise,.64+i*.12)];
    wisps[0].mesh.position.set(.52*side,.52,-1.46);
    wisps[1].mesh.position.set(.12*side,.92,1.08);
    unit.group.add(...wisps.map(w => w.mesh));
    // Amber spill on the paving beneath the parked car.
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(5,5).rotateX(-Math.PI/2),
      new THREE.ShaderMaterial({
        transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
        uniforms:{amount:{value:0}},
        vertexShader:`varying vec2 p;
          void main() {p=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`varying vec2 p; uniform float amount;
          void main(){gl_FragColor=vec4(1.,.26,.04,amount*exp(-18.*dot(p,p)));}`
      }));
    glow.position.set(.5*side,.068,-1.44);
    unit.group.add(glow);
    group.add(unit.group);
    return {...unit, wisps, glow};
  });
  function update(age:number, reduced:boolean, gallery = false) {
    for (const [i,unit] of units.entries()) {
      const {group,glass,wisps,glow,side} = unit;
      group.position.set(side*(gallery ? 1.92 : 6), 0, gallery ? -17 : vehicleZ);
      group.rotation.y = Math.PI + side*(gallery ? .44 : .25);
      const t = age - i * patrolDelay;
      if (glass && (t>=0 || glass.group.children.length)) glass.update(unit.marks,t,reduced);
      const life = reduced ? 0 : THREE.MathUtils.smoothstep(t,.28,1.1) * (1 - THREE.MathUtils.smoothstep(t,6.7,10.3));
      const hot = life * (1-THREE.MathUtils.smoothstep(t,4.8,7.5));
      glow.visible = hot > 0;
      glow.material.uniforms.amount.value = hot*(.74 + .09*Math.sin(t*12.8));
      for (const [j,wisp] of wisps.entries()) {
        wisp.mesh.visible = life > 0;
        wisp.time.value = t;
        wisp.heat.value = hot * (j ? .74 : 1);
        wisp.strength.value = life * (j ? .83 : 1);
      }
    }
  }
  return {group,update,dispose() { for (const unit of units) unit.glass?.dispose(); noise.dispose(); }};
}
