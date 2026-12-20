import * as THREE from 'three';
import { sprayTiming } from './sprayTiming.mjs';

// Align only the rendered officer during a confirmed spray. Ease from
// the walking heading along the shorter arc, with no change to patrol AI.
export function sprayYaw(yaw:number, officer:{x:number;z:number}, player:{x:number;z:number}, age:number) {
  const {raise,emit,lower}=sprayTiming;
  const amount=THREE.MathUtils.smoothstep(age,-raise,0)*(1-THREE.MathUtils.smoothstep(age,emit,emit+lower));
  const turn=Math.atan2(officer.x-player.x,officer.z-player.z)-yaw;
  return yaw+Math.atan2(Math.sin(turn),Math.cos(turn))*amount;
}

// Hold and arcade mist can overlap on different officers. All rigs share
// the same jet geometry. Only a rig that actually sprays needs uniforms.
export function createOfficerSprays(template: THREE.Mesh, sources: THREE.Object3D[]) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute([
    -1,-1,0, 1,-1,0, 1,1,0, -1,1,0
  ],3));
  geometry.setIndex([0,1,2,0,2,3]);
  // Even coverage along the jet, with a core, soft mist and stray drops.
  const seeds:number[]=[];
  for (const [layer,count] of [48,64,56].entries()) {
    for (let i=0;i<count;i++) {
      const angle=2.39996*i;
      const radius=Math.sqrt((i*23%count)/count);
      seeds.push(i/count,radius*Math.cos(angle),radius*Math.sin(angle),layer);
    }
  }
  geometry.instanceCount=seeds.length/4;
  geometry.setAttribute('seed',new THREE.InstancedBufferAttribute(new Float32Array(seeds),4));
  const material = new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    uniforms:{travel:{value:new THREE.Vector3()}, phase:{value:0}, strength:{value:0}},
    vertexShader:`
      uniform vec3 travel;
      uniform float phase, strength;
      attribute vec4 seed;
      varying vec2 uvLocal;
      varying vec4 tint;
      void main() {
        bool core=seed.w<.5, drop=seed.w>1.5;
        float t=fract(seed.x+phase*(core ? 8. : drop ? 5. : 3.));
        vec3 p=travel*t;
        float spread=(core ? .021 : drop ? .17 : .102)*t;
        p.xy+=seed.yz*spread;
        p.y-=drop ? .114*t*t : .009*t;
        float radius=core ? .017+.023*t : drop ? .003 : .018+.083*t;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        // Fade on the last few centimetres before the FPS near plane.
        float fade=smoothstep(.055,.225,-mv.z);
        mv.xy+=position.xy*radius;
        uvLocal=position.xy;
        vec3 brown=mix(vec3(.121,.029,.009),vec3(.486,.18,.062),.5+.5*seed.z);
        tint=vec4(brown,fade*strength*(core ? .68 : drop ? .84 : .22));
        gl_Position=projectionMatrix*mv;
      }
    `,
    fragmentShader:`
      varying vec2 uvLocal;
      varying vec4 tint;
      void main() {
        float edge=max(0.,1.-dot(uvLocal,uvLocal));
        gl_FragColor=vec4(tint.rgb,tint.a*edge*edge);
        #include <colorspace_fragment>
      }
    `
  });
  const source=new THREE.Mesh(geometry,material);
  sources.push(source);
  return function bind(grip:THREE.Mesh) {
    const can=template.clone();
    can.name='Police · hand spray';
    can.visible=false;
    can.userData.liveSpray=true;
    can.position.copy(grip.position);
    can.quaternion.copy(grip.quaternion);
    can.scale.setScalar(.82);
    can.translateY(-.026);
    can.translateZ(-.009);
    grip.parent!.add(can);
    let jet:typeof source | undefined;
    return {
      // Vertical offset above the wrist after scaling and fitting the can.
      nozzleHeight:.084,
      hide() {
        can.visible=false;
        if (jet) jet.visible=false;
      },
      show(face:THREE.Vector3, phase:number, calm:boolean) {
        can.visible=true;
        if (phase<0 || phase>=1) return;
        if (!jet) {
          jet=new THREE.Mesh(geometry,material.clone());
          jet.name='Police · brown spray';
          // The recessed nozzle of createPepperSpray, in its own frame.
          jet.position.set(0,.097,-.039);
          jet.frustumCulled=false;
          jet.userData.liveSpray=true;
          can.add(jet);
          sources.push(jet);
        }
        jet.visible=true;
        const u=jet.material.uniforms;
        jet.worldToLocal(u.travel.value.copy(face));
        u.phase.value=calm ? 0 : phase*.35;
        u.strength.value=(calm ? .72 : 1)*(1-THREE.MathUtils.smoothstep(phase,.88,1));
      }
    };
  };
}

export type OfficerSpray = ReturnType<ReturnType<typeof createOfficerSprays>>;
