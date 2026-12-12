import * as THREE from 'three';
import { environmentAt, environmentRandom } from '../../tirana-environment/weatherCore.mjs';

type SessionFrame = {
  elapsed: number;
  session?: {
    hour: string; weather: string; config: { weather: string };
    director: { event: string; age: number; duration: number }
  } | null;
};

const seed = 57;
const afternoon = environmentAt(seed);

// Sample the shared sun curve once per preset. This keeps the sun position,
// apartment windows, street lamps, fog and road materials on the same clock.
function sky(hour: number, weather: string, calm: boolean) {
  const solar = environmentAt(seed, ((24 + hour - afternoon.hour) % 24) * 180);
  const wet = weather === 'rain', mist = weather === 'fog';
  return {
    ...solar, name: wet ? 'Rain' : mist ? 'Mist' : 'Clear',
    cloud: wet ? .98 : mist ? .73 : .12,
    windX: wet ? 3.2 : 1.2, windZ: wet ? -1.3 : -.5,
    fog: mist ? .032 : wet ? .015 : .006,
    // Disable the shared falling streaks when reduced motion is requested.
    // Stationary puddles below still show the selected surface condition.
    rain: wet && !calm ? .94 : 0, wetness: wet ? 1 : mist ? .22 : 0
  };
}

function preset(hour: number) {
  return {
    clear: sky(hour, 'clear', false), fog: sky(hour, 'fog', false),
    rain: sky(hour, 'rain', false), still: sky(hour, 'rain', true)
  };
}
const day = preset(14.5), dusk = preset(17.75), night = preset(21.5);
const weatherFields = ['cloud', 'windX', 'windZ', 'fog', 'rain', 'wetness'] as const;

// CityRenderer owns precipitation and the mapped road puddles. The march
// also crosses pedestrian paving. Add local pools and low drifting mist here
// in two instanced draws, independent of camera position and NPC count.
export function createSessionEffects() {
  const group = new THREE.Group();
  group.visible = false;
  group.name = 'Revolucion · street weather';
  let presentation: ReturnType<typeof sky> | undefined;
  const transition = { ...day.clear };
  const time = { value: 0 }, dark = { value: 0 }, density = { value: 0 };
  const poolOpacity = { value: 0 };
  const noise = new THREE.DataTexture(
    Uint8Array.from({ length: 64 * 64 }, (_, i) => environmentRandom(27, i) * 256),
    64, 64, THREE.RedFormat
  );
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.magFilter = THREE.LinearFilter;
  noise.generateMipmaps = true;
  noise.minFilter = THREE.LinearMipmapLinearFilter;
  noise.needsUpdate = true;
  const uniforms = { time, dark, density, poolOpacity, grain: { value: noise } };
  const quad = new THREE.PlaneGeometry(2, 2);
  const water = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -2,
    vertexShader: `
      varying vec2 p;
      varying float grazing, phase;
      void main() {
        p = position.xy;
        phase = float(gl_InstanceID) * 1.618;
        vec4 eye = modelViewMatrix * instanceMatrix * vec4(position, 1.);
        grazing = pow(1. - clamp(dot(-normalize(eye.xyz), modelViewMatrix[1].xyz), 0., 1.), 3.);
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      uniform sampler2D grain;
      uniform float time, dark, poolOpacity;
      varying vec2 p;
      varying float grazing, phase;
      void main() {
        vec2 uv = p * vec2(.054,.103) + phase;
        float bank = texture2D(grain, uv).r * .75 + texture2D(grain, uv * 3.7).r * .25;
        float mask = 1. - smoothstep(.55, .92, length(p) + .52 * (.5 - bank));
        if (mask < .01) discard;
        float age = fract(time * 1.54 + phase);
        vec2 center = vec2(sin(phase),cos(phase)) * .35;
        float d = length((p - center) * vec2(1., 2.));
        float ring = abs(d - sqrt(age) * .57);
        float ripple = (1. - smoothstep(.008,.058,ring)) * sin(3.14159 * age);
        float shine = texture2D(grain, uv * vec2(2.,8.) + vec2(0.,time*.13)).r;
        vec3 sky = mix(vec3(.49,.64,.8), vec3(.044,.073,.13),dark);
        vec3 reflectance = sky * (.16 + grazing * (.38 + shine));
        gl_FragColor = vec4(reflectance + ripple * .36, mask * poolOpacity * (.39 + grazing * .34 + ripple * .21));
        #include <colorspace_fragment>
      }`
  });
  const vapour = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `
      uniform float time;
      varying vec2 p;
      varying float fade, phase;
      void main() {
        p = position.xy;
        phase = float(gl_InstanceID) * 2.39996;
        vec4 eye = modelViewMatrix * instanceMatrix[3];
        vec2 offset = (p + vec2(.14 * sin(time * .4 + phase),0.))
                      * vec2(instanceMatrix[0].x, instanceMatrix[1].y);
        float height = instanceMatrix[3].y + dot(offset, modelViewMatrix[1].xy);
        fade = smoothstep(.02,.43,height) * smoothstep(2.,8.,-eye.z);
        eye.xy += offset;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      uniform sampler2D grain;
      uniform float time, dark, density;
      varying vec2 p;
      varying float fade, phase;
      void main() {
        vec2 uv = p * vec2(.072,.042) + phase - time * vec2(.019,.004);
        float n = .65 * texture2D(grain, uv).r + .35 * texture2D(grain, uv * 2.87).r;
        float falloff = 1. - smoothstep(.12, .91, dot(p,p) + (.5 - n)*.32);
        vec3 mist = mix(vec3(.79,.87,.91),vec3(.19,.25,.41),dark);
        gl_FragColor = vec4(mist, falloff * fade * n * density);
        #include <colorspace_fragment>
      }`
  });
  const pools = new THREE.InstancedMesh(quad, water, 54);
  const wisps = new THREE.InstancedMesh(quad, vapour, 22);
  pools.renderOrder = -1;
  wisps.renderOrder = 3;
  const pose = new THREE.Object3D();
  let id = 0;
  const sample = () => environmentRandom(2027, id++);
  for (let i = 0; i < pools.count; ++i) {
    pose.position.set((sample() - .5) * 16, .032, 2 - sample() * 74);
    pose.rotation.set(-Math.PI / 2, 0, sample() * Math.PI);
    const size = .36 + sample() * .69;
    pose.scale.set(size, 1.95 * size, 1);
    pose.updateMatrix();
    pools.setMatrixAt(i, pose.matrix);
  }
  pose.rotation.set(0, 0, 0);
  for (let i = 0; i < wisps.count; ++i) {
    pose.position.set((i % 2 ? -1 : 1) * (3 + sample() * 6), .53 + sample() * .47, 3 - i * 3.5);
    pose.scale.set(3.2 + sample() * 3, .86 + sample() * 1.28, 1);
    pose.updateMatrix();
    wisps.setMatrixAt(i, pose.matrix);
  }
  group.add(pools, wisps);
  return {
    group, get presentation() { return presentation; },
    update({ elapsed, session }: SessionFrame, calm: boolean) {
      if (!session) {
        group.visible = false;
        presentation = undefined;
        return;
      }
      const profile = session.hour === 'night' ? night : session.hour === 'dusk' ? dusk : day;
      const { event, age, duration } = session.director;
      const mist = session.config.weather === 'fog';
      const base = mist ? profile.fog : profile.clear;
      const storm = calm ? profile.still : profile.rain;
      let rain = session.weather === 'rain' ? 1 : 0;
      // A temporary shower gathers and clears on the director clock.
      // Seeking, pausing or replaying never accumulates interpolation error.
      if (event === 'rain' && session.config.weather !== 'rain' && !calm) {
        rain *= THREE.MathUtils.smoothstep(age, 0, .85) * THREE.MathUtils.smoothstep(duration - age, 0, 1.2);
      }
      presentation = rain > 0 ? storm : base;
      if (rain > 0 && rain < 1) {
        Object.assign(transition, storm);
        for (const key of weatherFields) transition[key] = THREE.MathUtils.lerp(base[key], storm[key], rain);
        presentation = transition;
      }
      group.visible = rain > 0 || mist;
      pools.visible = rain > 0;
      poolOpacity.value = rain;
      time.value = calm ? 0 : elapsed;
      dark.value = presentation.night;
      density.value = THREE.MathUtils.lerp(mist ? .38 : 0, .14, rain);
    },
    dispose() {
      group.removeFromParent();
      group.clear();
      pools.dispose();
      wisps.dispose();
      quad.dispose();
      water.dispose();
      vapour.dispose();
      noise.dispose();
    }
  };
}
