import {flaskStyle,lighterPose,sparkAt} from './festivalIgnition.mjs';
import {festivalCharm,type Charm} from './festivalCharm';
import * as T from 'three';
import { burnSeconds, type ignition } from './vehicleFire.mjs';
import { festivalGrain } from './festivalGlow';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { gripPoint, type Effect, type Shot, type ArcadePose, type startArcade } from './arcade.mjs';
import { arcadeGrip, novaFrame } from './arcadeGrip.mjs';
import { novaAnswer, novaColour, novaFlight } from './nova.mjs';
import { festivalStick, starCount, starStart, starSpacing } from './festivalStick';

type Fire = ReturnType<typeof ignition>;
type Frame = { trucks?:readonly {fire?:Fire|null}[]; player: { x: number; z: number }; duel: ReturnType<typeof startArcade>; elapsed?: number; session?: { mode:string; field?: {supportKarts?:readonly {fire?:Fire|null}[]} | null } | null };
type Zone = Frame['duel']['zones'][number];

const { sin, cos, PI } = Math;
const { smoothstep } = T.MathUtils;
const tau = 2 * PI;
const sun = 0xffc24f, ember = 0xff500e, rose = 0xff367b, white = 0xfff7c4, aqua = 0x70fff3;
// The visible game items are never clipped by the auxiliary spark budget.
// Keep one grip for Turi alongside at most eight crowd performers.
const maxShots = 32, maxCarriers = 9, maxZones = 6;
const spriteBudget = 672, sparkBudget = 528;
const sparkColors = [white, sun, rose, ember, sun, aqua];
const willow = (spread:number, age:number, rise:number) => 4*rise*spread*(1-spread) - 3.2*age*age;

// A festival light and a blown-glass flask with a round seal. Pack all
// opaque metalwork and gems of a given prop into one vertex-coloured draw.
export function ornament(nova: boolean, charm?:Charm) {
  const parts: T.BufferGeometry[] = [];
  const tint = new T.Color();
  function add(g: T.BufferGeometry, hex: number, x: number, y: number, z: number) {
    g.translate(x, y, z);
    const flat = g.index ? g.toNonIndexed() : g;
    if (flat !== g) g.dispose();
    flat.deleteAttribute('uv');
    const n = flat.attributes.position.count;
    const colors = new Float32Array(n * 3);
    tint.setHex(hex);
    for (let i = 0; i < n; i++) tint.toArray(colors, i * 3);
    flat.setAttribute('color', new T.BufferAttribute(colors, 3));
    parts.push(flat);
  }
  function seal(x: number, y: number, z: number, size: number, hue: number) {
    const outline = new T.Shape();
    for (let i = 0; i < 10; i++) {
      const a = i * PI / 5, r = size * .82;
      if (i === 0) outline.moveTo(0, r);
      else outline.lineTo(sin(a) * r, cos(a) * r);
    }
    outline.closePath();
    add(new T.ExtrudeGeometry(outline, {
      depth: size * .15, bevelThickness: size * .1, bevelSize: size * .082, bevelSegments: 1
    }), hue, x, y, z - size * .075);
  }
  if (charm) {
    festivalCharm(charm,add);
  } else if (nova) {
    festivalStick(add);
  } else {
    for (const [y, radius] of [[-.126, .057], [.104, .027], [.176, .029]]) {
      add(new T.TorusGeometry(radius, .004, 6, 24).rotateX(PI / 2), sun, 0, y, 0);
    }
    add(new T.OctahedronGeometry(.031), aqua, 0, .202, 0);
    seal(0, -.009, .069, .031, white);
    for (const side of [-1, 1]) {
      const arc = new T.CatmullRomCurve3([
        new T.Vector3(0, .104, .027), new T.Vector3(side * .053, .042, .043),
        new T.Vector3(side * .053, -.073, .043), new T.Vector3(0, -.126, .057)
      ]);
      add(new T.TubeGeometry(arc, 16, .0025, 5), 0xf49d39, 0, 0, 0);
    }
  }
  const packed = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return packed;
}

export function crystal(capacity = maxShots + maxCarriers) {
  const profile = [[0,-.118], [.047,-.132], [.057,-.132], [.066,-.12], [.068,-.098],
    [.068,.039], [.065,.058], [.058,.07], [.035,.09], [.026,.105],
    [.024,.157], [.028,.162], [.029,.176], [.026,.183], [0,.183]];
  const glass = new T.LatheGeometry(profile.map(([r,y]) => new T.Vector2(r,y)), 32);
  const finish = new T.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `
      varying vec3 n, eye, local;
      void main() {
        vec4 v = modelViewMatrix * instanceMatrix * vec4(position, 1.);
        n = normalMatrix * mat3(instanceMatrix) * normal;
        local = position;
        eye = -v.xyz;
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `
      varying vec3 n, eye, local;
      void main() {
        vec3 ray = reflect(-normalize(eye), normalize(n));
        float edge = pow(1.-clamp(dot(normalize(eye),normalize(n)),0.,1.), 1.75);
        float streak = smoothstep(.96,.995,dot(ray,normalize(vec3(-.62,.66,.35))));
        float glint = (1.-smoothstep(.03,.12,abs(ray.x-.79))) * smoothstep(-.37,.19,ray.y);
        float fillet = 1.-smoothstep(.001,.004,abs(local.y+.097));
        // Tall reflections break into panes as the glass turns. Fresnel
        // edges stay cool while the inner pool picks up a warm caustic.
        float window = 1.-smoothstep(.045,.082,abs(ray.x+.48));
        float pane = smoothstep(.03,.16,abs(fract(ray.y*3.)-.5));
        window *= pane*smoothstep(-.26,-.19,ray.y)*(1.-smoothstep(.62,.67,ray.y));
        float spiral = sin(local.y*72.+local.x*41.+local.z*23.);
        float plume = (1.-smoothstep(-.061,.05,local.y+.012*spiral))*(1.-edge);
        vec3 tint = mix(vec3(.015,.29,.22),vec3(.21,.84,.72),edge);
        tint = mix(tint,vec3(1.,.205+.12*spiral,.014),plume);
        float caustic = 1.-smoothstep(.001,.007,abs(local.y+.012*spiral+.015));
        tint += vec3(1.,.57,.04)*(.49*caustic+.32*fillet);
        float reflectance = .92*streak+.72*glint+.32*fillet+.43*window;
        gl_FragColor = vec4(tint + vec3(.76,.94,1.)*reflectance, min(1.,.44+.48*edge+reflectance+.35*plume));
        #include <colorspace_fragment>
      }`
  });
  return new T.InstancedMesh(glass, finish, capacity);
}

// A single camera-facing draw contains smoke, curling flame, soft haloes
// and bright star cores. Columns store per-instance data, not orientation.
const smoke = 0, fire = 1, halo = 2, gleam = 3, streak = 4, bloom = 5, reflection = 6;
function sprites(grain: T.DataTexture) {
  const m = new T.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: { grain: { value: grain } },
    vertexShader: `
      varying vec2 p;
      varying vec3 tint;
      varying float alpha, phase, mode;
      void main(){
        p = position.xy;
        vec4 eye = modelViewMatrix * instanceMatrix[3];
        alpha = instanceMatrix[2].z;
        phase = instanceMatrix[0].z;
        mode = instanceMatrix[1].z;
        tint = instanceColor;
        if (mode > 5.5) {
          // A diffuse pool of reflected light on the road travels with
          // the comet. Keep it in this same batch, even on mobile.
          eye += modelViewMatrix * vec4(p.x*instanceMatrix[0].x,0.,-p.y*instanceMatrix[1].y,0.);
        } else if (mode > 3.5 && mode < 4.5) {
          vec4 tail = modelViewMatrix * vec4(instanceMatrix[0].xyz,1.);
          vec4 tangent = eye-tail;
          eye = mix(tail,eye,uv.x);
          // Follow a curved ribbon in world up, keeping the width
          // perpendicular to the projected tangent through its crest.
          vec4 bend = modelViewMatrix[1]*instanceMatrix[1].x;
          eye += bend*(1.-p.x*p.x);
          tangent -= bend*(4.*p.x);
          vec2 axis = eye.xy*tangent.z-tangent.xy*eye.z;
          vec2 side = vec2(-axis.y,axis.x)/max(length(axis),.0001);
          eye.xy += p.y * side * instanceMatrix[1].y;
        } else {
          eye.xy += p * vec2(instanceMatrix[0].x,instanceMatrix[1].y);
          // Airflow bends the tip in world space while the root stays on
          // its support even if the player rotates the camera.
          if (mode > .5 && mode < 1.5)
            eye += modelViewMatrix * vec4(instanceMatrix[2].x,0.,instanceMatrix[2].y,0.) * (.5+.5*p.y);
        }
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      varying vec2 p;
      varying vec3 tint;
      varying float alpha, phase, mode;
      uniform sampler2D grain;
      // Advect two scales of noise through the silhouette. Use the
      // simulation's phase so every wisp holds still during a pause.
      float billows(vec2 uv) {
        float coarse = texture2D(grain,uv).r;
        float fine = texture2D(grain,uv*3.7+vec2(.12,.018*coarse)).r;
        return .71*coarse+.29*fine-.5;
      }
      void main() {
        float d = dot(p,p);
        if (d > 1.) discard;
        float feather = 1.-smoothstep(.59,1.,d);
        vec3 c = tint;
        float a;
        if (mode < .5) {
          vec2 uv = p*.045-vec2(.019,.031)*phase;
          float n = billows(uv);
          float curl = .10*sin(8.*p.x+phase)*sin(7.*p.y-2.*phase)-.46*n;
          a = (1.-smoothstep(.03,.88,d+curl))*feather*(.8+.62*n);
          c *= .94 + .44*p.y + .51*n;
          c += .042*(1.-d);
        } else if (mode < 1.5) {
          float t = p.y*.5+.5;
          float swirl = sin(6.*p.y-3.*phase) + .5*sin(10.*p.y-5.*phase+.6);
          float n = billows(p*vec2(.068,.041)-vec2(.008,.094)*phase);
          float x = p.x + t*(.22*swirl+.26*n);
          float tip = .91+.08*sin(phase*3.);
          float f = length(vec2(x*(1.+1.18*t), (t-.32)*1.51));
          f += t*.20*sin(9.*x+phase+3.*p.y) + .063*sin(17.*x+5.*p.y-4.*phase);
          f += n*(.21+.57*t);
          // A secondary tongue peels away as the hot core rises. Reuse
          // the two grain samples above for the thin turbulent boundary.
          float fork = x+.31*sin(phase*.81+2.*t)+.42*n;
          float tongue = length(vec2(fork*3.7,(t-.43)*1.96))+.28*n;
          f = min(f,tongue+.10);
          a = (1.-smoothstep(tip-.25,tip,f))*feather;
          c = mix(tint,vec3(1.,.48,.019),1.-smoothstep(.28,.79,f));
          c = mix(c,vec3(1.,.99,.69),1.-smoothstep(.11,.55,f+.37*t));
          c *= 1.-.43*smoothstep(.49,.98,t);
        } else if (mode < 2.5) {
          a = exp(-4.8*d) * feather;
        } else if (mode < 3.5) {
          float rays = 1.-smoothstep(.01,.043,abs(p.x*p.y));
          float star = 1.-smoothstep(.007,.031,abs(p.x*p.x-p.y*p.y));
          a = max((rays+.62*star*(1.-d))*feather,1.-smoothstep(.02,.32,d));
          c = mix(c,vec3(1.,1.,.94),1.-smoothstep(.01,.23,d));
        } else if (mode < 4.5) {
          float u = .5 + .5*p.x;
          // Keep a fine white filament inside a wider, cooling coloured wake.
          float transverse = abs(p.y)/(.31+.65*u);
          float core = 1.-smoothstep(.02,.25,transverse);
          float glow = 1.-smoothstep(.08,1.,transverse);
          a = smoothstep(0.,.71,u) * (.56*glow+.44*core) * feather;
          c = mix(c,vec3(1.,.99,.78),core*(.27+.73*u));
        } else if (mode > 5.5) {
          a = exp(-4.6*d)*feather;
        } else {
          // Expanding scalloped rim with a core that cools before its edge.
          float theta = atan(p.y,p.x);
          float curl = .08*sin(5.*theta+phase*5.)+.04*cos(13.*theta-phase*7.);
          float n = billows(p*.06-phase*.041);
          float r = sqrt(d)*(1.+curl+.24*n);
          float ridge = 1.-smoothstep(.0,.14,abs(r-.71));
          float core = 1.-smoothstep(.13,.76,r+phase*.43);
          a = (.75*ridge+core)*feather;
          c = mix(tint,vec3(1.,.92,.53),core);
        }
        gl_FragColor = vec4(c, a*alpha);
        #include <colorspace_fragment>
      }`
  });
  return new T.InstancedMesh(new T.PlaneGeometry(2, 2, 6, 1), m,
    spriteBudget);
}

function sigils() {
  const m = new T.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -2,
    vertexShader: `
      varying vec2 p;
      varying vec2 clockFade;
      void main(){
        p = position.xy;
        clockFade = instanceColor.rg;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p.x,0.,-p.y,1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      varying vec2 clockFade;
      void main(){
        float r = length(p);
        if (r > 1.) discard;
        float t = clockFade.x;
        float a = atan(p.y,p.x);
        float edge = 1.-smoothstep(.008,.04,abs(r-.955));
        float curl = .68+.074*sin(a*5.+t)+.036*sin(a*8.-2.*t);
        float heat = 1.-smoothstep(.03,.34,abs(r-curl));
        float dots = smoothstep(.86,.99,cos(18.*a))*(1.-smoothstep(.01,.038,abs(r-.865)));
        // Keep the exact boundary readable over the pool of reflected firelight.
        float hot = heat*(.64+.22*cos(9.*a+t)+.14*sin(13.*a-1.8*t));
        vec3 c = mix(vec3(.88,.053,.003), vec3(1.,.46,.033),hot);
        c = mix(c,vec3(1.,.83,.29),min(1.,edge+dots));
        gl_FragColor = vec4(c,min(.93,.18+.66*hot+.62*edge+dots)*clockFade.y);
        #include <colorspace_fragment>
      }`
  });
  return new T.InstancedMesh(new T.PlaneGeometry(2, 2), m, maxZones);
}

function buildPool(group: T.Group) {
  const batches: T.InstancedMesh<T.BufferGeometry, T.Material>[] = [];
  function pool(name: string, mesh: T.InstancedMesh<T.BufferGeometry, T.Material>, order = 0) {
    mesh.name = 'Festival · ' + name;
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    batches.push(mesh);
    group.add(mesh);
    return mesh;
  }
  function enamel() {
    return new T.MeshStandardMaterial({
      vertexColors: true, metalness: .37, roughness: .24, emissive: 0x3e1705
    });
  }
  const totem = pool('Nova', new T.InstancedMesh(ornament(true), enamel(), maxCarriers));
  const flask = pool('Flare trim', new T.InstancedMesh(ornament(false), enamel(), maxShots + maxCarriers));
  const glass = pool('Flare crystal', crystal(), 3);
  // Allocate only on first use. Standalone arcade keeps its six batches.
  const charms=new Map<Charm,ReturnType<typeof pool>>();
  function prop(name:Charm) {
    let mesh=charms.get(name);
    if (!mesh) {
      const capacity=name==='Flip lighter'||name==='Lighter lid'?1:maxShots+1;
      mesh=pool(name,new T.InstancedMesh(ornament(false,name),enamel(),capacity));
      charms.set(name,mesh);
    }
    return mesh;
  }
  let seed = 2743;
  const grain = festivalGrain(() => (seed = 16807*seed % 2147483647) / 2147483647);
  const sprite = pool('Firelight', sprites(grain), 2);
  const ring = pool('Sun circles', sigils(), 1);
  const shards = pool('Stardust', new T.InstancedMesh(new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({ toneMapped: false }), sparkBudget));
  const pose = new T.Object3D(), color = new T.Color(), card = new T.Matrix4();

  function emit(mesh: T.InstancedMesh, matrix: T.Matrix4, tint?: T.Color) {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    mesh.setMatrixAt(mesh.count, matrix);
    if (tint) mesh.setColorAt(mesh.count, tint);
    mesh.count++;
  }

  function light(mode: number, x: number, y: number, z: number,
    w: number, h: number, alpha: number, phase: number, hex: number, windX = 0, windZ = 0) {
    card.makeScale(w, h, alpha).setPosition(x, y, z);
    card.elements[2] = phase;
    card.elements[6] = mode;
    card.elements[8] = windX;
    card.elements[9] = windZ;
    emit(sprite, card, color.setHex(hex));
  }

  function trail(x: number, y: number, z: number, tx: number, ty: number, tz: number,
    width: number, fade: number, hue: number, bend = 0) {
    card.makeScale(tx, width, fade).setPosition(x, y, z);
    card.elements[1] = ty;
    card.elements[2] = tz;
    card.elements[4] = bend;
    card.elements[6] = streak;
    emit(sprite, card, color.setHex(hue));
  }

  function spark(x: number, y: number, z: number, rotation: number,
    size: number, stretch: number, hex: number, flat = false) {
    pose.position.set(x, y, z);
    pose.rotation.set(rotation * .65, rotation, rotation * 1.24);
    pose.scale.set(size, size * stretch, flat ? .17 * size : size);
    pose.updateMatrix();
    emit(shards, pose.matrix, color.setHex(hex));
  }

  function bottle(x: number, y: number, z: number, yaw: number, spin: number, phase: number, slip = 0, skin = 0, lit = true) {
    pose.position.set(x, y, z);
    pose.rotation.set(spin, yaw, -.09, 'YXZ');
    pose.scale.setScalar(1);
    pose.updateMatrix();
    if (skin) emit(prop(skin===1?'Violet comet':'Ruby lantern'),pose.matrix);
    else {
      emit(flask, pose.matrix);
      emit(glass, pose.matrix);
    }
    if (!lit) return;
    const tip=skin===2 ? .144 : .205;
    light(halo, x, y, z, .135, .213, .41, phase, sun);
    // The cap tumbles with the prop but its flame always rises in world up.
    const m = pose.matrix.elements;
    light(fire, x+tip*m[4], y+tip*m[5]+.052, z+tip*m[6], .064, .115, .94, phase, ember,
      slip*sin(yaw),slip*cos(yaw));
  }

  function lighter(p:ArcadePose,point:{x:number,y:number,z:number},t:number,calm:boolean) {
    const right=arcadeGrip(p,calm);
    const v=p.action?.kind==='nova'?novaFrame(p,calm):null;
    const support=v && {right:right.right+.32*v.right,height:right.height+.32*v.height,forward:right.forward+.32*v.forward};
    const left=lighterPose(p.action,right,support);
    if (!left) return;
    const r=left.right-right.right,f=left.forward-right.forward;
    const x=point.x+r*cos(p.facing)+f*sin(p.facing);
    const y=point.y+left.height-right.height;
    const z=point.z+r*sin(p.facing)-f*cos(p.facing);
    pose.position.set(x,y,z);
    pose.rotation.set(0,-p.facing,0,'YXZ');
    pose.scale.setScalar(1);
    pose.updateMatrix();
    emit(prop('Flip lighter'),pose.matrix);
    pose.position.set(x-.025*cos(p.facing),y+.051,z-.025*sin(p.facing));
    pose.rotation.z=left.lid*2.23;
    pose.updateMatrix();
    emit(prop('Lighter lid'),pose.matrix);
    if (left.glow) {
      light(fire,x,y+.08,z,.026,.055,.97,t,sun);
      light(halo,x,y+.08,z,.094,.115,.52,t,sun);
    }
  }

  function carry(actor: Frame['player'], p: ArcadePose, t: number, calm: boolean, offset?: T.Vector3) {
    const a = p.action, kind = a?.kind ?? p.selected;
    if (p.gloveBusy || p.fall || p.reach || p.guard > .2 || !isSurge(kind)) return;
    if (kind === 'flare' && (a?.spent || p.ammo?.flare === 0)) return;
    const point = gripPoint(actor, p, calm);
    if (offset) {
      point.x += offset.x;
      point.y += offset.y;
      point.z += offset.z;
    }
    const { x, y, z } = point;
    if (a?.ignition!=null && a.ignition<.32) lighter(p,point,t,calm);
    const lit=!p.careerLighter || (a?.ignition??0)>=sparkAt;
    if (kind === 'flare') {
      const lead=a?.ignition==null?0:sparkAt;
      const tilt = a && !calm ? .36*sin(PI*Math.min(1,Math.max(0,a.age-lead)/(a.wind-lead))) : 0;
      return bottle(x, y, z, -p.facing, .1+tilt, t*2,0,a?.skin??flaskStyle(p),lit);
    }
    const frame = novaFrame(p,calm);
    pose.position.set(x, y, z);
    pose.rotation.set(frame.pitch, -p.facing + frame.yaw, 0, 'YXZ');
    pose.scale.setScalar(1);
    pose.updateMatrix();
    emit(totem, pose.matrix);
    if (!lit) return;
    // Use this instance's own basis so the animated light travels along
    // the same face the hands are carrying, even at a steep camera tilt.
    const matrix = pose.matrix.elements;
    const beat = calm ? 0 : Math.max(0,(a?.pulses ?? 0)-1);
    const row = beat % starCount;
    const shade = novaColour(beat);
    const r = .102 + frame.pulse * .047;
    const band = starStart + row*starSpacing;
    light(halo, x-matrix[8]*band, y-matrix[9]*band, z-matrix[10]*band,
      r,r,.49+frame.pulse*.23,t,shade);
    light(gleam, x-matrix[8]*band+matrix[4]*.057, y-matrix[9]*band+matrix[5]*.057,
      z-matrix[10]*band+matrix[6]*.057, .032+.019*frame.pulse,.043+.023*frame.pulse,.86,t,white);
  }

  function fly(item: Shot, calm: boolean, career: boolean) {
    const { x, y, z, kind, age, vx, vy, vz, gravity = 0 } = item;
    if (!isSurge(kind) || age < 0 || age >= item.life) return;
    const nova = kind === 'nova';
    const beat = item.action.novaBeat ?? item.action.id;
    const flight = nova && !item.action.group ? novaFlight(item.action.novaBeat ?? 0) : null;
    const shade = nova ? novaColour(beat) : ember;
    const t = calm ? 0 : age;
    if (!calm && age > 0) {
      // Sample the actual path backwards, stopping at the release pose.
      const wake = flight?.wake ?? (nova ? .107 : .082);
      const lagTime = Math.min(age, wake);
      trail(x, y, z, x - vx * lagTime, y - vy * lagTime - .5 * gravity * lagTime * lagTime,
        z - vz * lagTime, flight?.width ?? (nova ? .124 : .052), .96, shade, gravity*lagTime*lagTime/8);
      // A loose cone in the plane across the velocity. Falling grit below
      // the path must stay behind the projectile even at a steep elevation.
      const speed = Math.hypot(vx,vy,vz) || 1;
      const horizontal = Math.hypot(vx,vz);
      const sx = horizontal ? -vz/horizontal : 1, sz = horizontal ? vx/horizontal : 0;
      // The previous positions are sampled on the real ballistic arc. Never
      // create a disconnected tail before release or beyond an impact.
      if (career && nova && !item.action.group) for(let i=1;i<=5;i++){
        const lag=.033*i;
        if(lag>age)break;
        const u=lag/.2, w=.085+.26*u;
        light(smoke,x-vx*lag+.15*u*u,y-vy*lag-.5*gravity*lag*lag+.085*u,
          z-vz*lag,w,w*1.18,.43*(1-u),beat+i+u,0x948e87);
      }
      const twist = flight?.shape==='rings';
      const fork = twist || flight?.shape==='fan';
      const rain = flight?.shape==='willow' || flight?.shape==='palm';
      const n = item.action.group ? 3 : nova ? 8 : 6;
      for (let i = n; i > 0; i--) {
        const lag = i * (item.action.group ? .024 : flight ? wake/n : .013);
        if (lag > age) continue;
        const u = i / (n + 1);
        const ax = x - vx * lag, az = z - vz * lag;
        const ay = y - vy * lag - .5 * gravity * lag * lag;
        const radius = (nova ? .194 : .097) * (1 - .48 * u);
        if (nova || i%2) light(halo, ax, ay, az, radius, radius, .55*(1-u), t, i>1 ? shade : sun);
        if (i % 2 === 0) {
          // Detached points flare out across the direction of travel.
          // The split tails rotate, while hanging gold tips cool and drop.
          const a = twist ? age*13+i*PI/2 : fork ? (i-1)*PI/4 : beat+t*8+i*2.4;
          const side = (fork ? .39 : .17)*u*cos(a);
          const up = (fork ? .41 : .17)*u*sin(a) - (rain ? .29*u*u : 0);
          const ex = ax + sx*side - sz*vy/speed*up;
          const ey = ay + horizontal/speed*up - 4.9*lag*lag;
          const ez = az + sz*side + sx*vy/speed*up;
          const hue = rain ? sun : i%4 ? white : shade;
          spark(ex,ey,ez,a,.016*(1-.5*u),1.76,hue);
          if (fork) {
            // A pair of curling wakes for the rings, four straight
            // diverging filaments for the fan. All end on the same tip.
            const bend=twist ? (i%4 ? .19 : -.19)*u : 0;
            trail(x,y,z,ex,ey,ez,.067,.91,i%4 ? shade : twist ? aqua : sun,bend);
          } else if (nova) {
            // End each short offshoot before the launch point.
            const dt = Math.min(age-lag,rain ? .028 : .008);
            trail(ex,ey,ez,ex-vx*dt,ey-vy*dt-.5*gravity*dt*dt,ez-vz*dt,
              .035,.83*(1-u*u),hue,rain ? .03 : 0);
            if (flight?.shape==='star') light(gleam,ex,ey,ez,.096,.096,1-.48*u,0,hue);
            if (rain) {
              const lift=flight?.shape==='willow' ? .14 : -.07;
              trail(ex,ey,ez,ax+vx*lag*.54,ay+vy*lag*.54,az+vz*lag*.54,.056,.87,hue,lift*u);
            }
          } else light(smoke,ax,ay+.12*u,az,.06+.14*u,.1+.09*u,.5*(1-u),a,0x624546);
        }
      }
    }
    if (!nova) return bottle(x, y, z, Math.atan2(-vx,-vz), .1-t*8.2, t*4,
      Math.min(.135,.01*Math.hypot(vx,vz))*smoothstep(t,0,.052),item.action.skin);
    const head = calm || !flight ? .29 : .12+1.75*flight.width;
    light(halo, x, y, z, head, head, .97, t, shade);
    const glint = !calm && flight?.shape==='star' ? .265 : .175;
    light(gleam, x, y, z, glint, glint, 1, t, white);
    if (!calm && flight && y<2.6) {
      const spill=.58+.56*y;
      light(reflection,x,.053,z,spill,spill,.38*(1-smoothstep(y,.16,2.6)),0,shade);
    }
  }

  function burst(e: Effect & {nx?:number; nz?:number}, calm: boolean, career: boolean) {
    const { x, y, z, age, kind, id } = e;
    if (!isSurge(kind) || e.result === 'interrupted' || age < 0 || age >= .7) return;
    const flare = kind === 'flare';
    const fade = 1 - smoothstep(age, .085, .56);
    const spread = calm ? .43 : 1 - Math.exp(-7 * age);
    // Crowd replies and legacy records have no player beat. Their three
    // original shapes still follow the corresponding sound cue.
    const beat = e.novaBeat ?? id;
    const shade = flare ? ember : novaColour(beat);
    const style = novaFlight(e.novaBeat ?? id%3).shape;
    const blocked = e.material === 'shield';
    // The sweep supplies an inward normal on glass, metal and shields.
    // Glancing hits should spread along the surface, not the line of aim.
    const {nx:normalX=0,nz:normalZ=0} = e;
    const normal = Math.hypot(normalX,normalZ);
    const flat = !flare && (style==='star' || style==='fan');
    const surface = normal > 0 || blocked || flat;
    const nx = normal ? normalX / normal : e.dx, nz = normal ? normalZ / normal : e.dz;
    const scale = e.airburst ? 2.5 : 1;
    const strength = scale * (flare && e.material === 'metal' ? 1.28 : blocked ? .83 : 1) * (e.group ? .72 : 1);
    if (fade > 0) {
      const r = (.235 + spread * (flare ? 1.1 : .92)) * strength;
      // Compress near-ground flashes upward without moving an airborne hit.
      const half=career && !calm && y<r ? (y+r)*.5 : r;
      const center=y+(r-half);
      light(halo, x, center, z, r, half, .85 * fade, 0, shade);
      light(gleam, x, center, z, .42 * r, .52 * half, fade, 0, sun);
      if (!calm) {
        if (flare || style === 'peony') light(bloom, x, center, z, r, half, fade * (flare ? .9 : .54), age*2.1, shade);
        else if (style === 'rings') {
          light(bloom,x,y,z,r*1.38,r*.94,fade*.8,age*2.1,shade);
          if (age > novaAnswer) {
            const inner = strength*(1-Math.exp(-8*(age-novaAnswer)));
            light(bloom,x,y,z,inner*.94,inner*1.04,fade*.78,age*2.1,white);
          }
        } else if (style==='star') {
          light(gleam,x,center,z,r*1.42,half===r ? r*1.42 : half,fade*.51,0,shade);
        } else if (style==='fan' && age>novaAnswer) {
          const opening=1-Math.exp(-9*(age-novaAnswer));
          light(bloom,x,y+.38*opening,z,r*opening,r*.6*opening,fade*.58,age,shade);
        }
        if (!flare && !e.group && y<2.6) {
          const spill=(1.25+.96*spread)*strength;
          light(reflection,x,.054,z,spill,spill,.46*fade*(1-smoothstep(y,.35,2.6)),0,shade);
        }
      }
    }
    if (calm) return;
    if (!flare && !e.group) {
      // The same short-lived batch lights up the lingering pastel smoke.
      const opacity = smoothstep(age,.01,.19)*(1-smoothstep(age,.21,.7));
      for (let i=0; i<(career?6:3); i++) {
        const a = 2.4*i+beat;
        const r = (.12 + .36*spread)*strength;
        const w = (.14+.48*spread+(career ? .36*age:0))*strength;
        const dx = surface ? r*(sin(a)*nz-.28*nx) : r*cos(a);
        const dz = surface ? -r*(sin(a)*nx+.28*nz) : r*sin(a);
        light(smoke,x+dx,y+age*(.7+.31*i),z+dz,w,w*.88,
          opacity*(i ? .36 : .45),a+age*1.4,i ? (career?0xadaba5:0xdaceda) : shade);
      }
    }
    if (flare) {
      const count = e.group ? 2 : career ? 9 : 6;
      for (let i=0; i<count; i++) {
        const a = i*tau/count+id;
        const dx = strength*.49*spread*(surface ? sin(a)*nz-.24*nx : sin(a));
        const dz = strength*.49*spread*(surface ? -sin(a)*nx-.24*nz : cos(a));
        const size = strength*(.22+.36*spread+(career ? .15*spread:0));
        const h = size*(1.05+.33*sin(a+age*9.)+(career ? .48*(1-fade):0));
        const lift = age*(.75+.38*cos(a));
        // The sprite dimensions are half-extents. Keep the whole feather
        // above the road so the depth buffer cannot shear off the foot.
        const half=career ? .81*h : h;
        if (fade > 0) light(fire,x+dx,y+(career ? half : h*.62)+lift,z+dz,size,half,fade,a+age*5,ember);
        const soot=career?size*(.86+age*1.38):size;
        light(smoke,x+dx*.85+(career ? .45*age*age:0),y+age*1.73+lift,z+dz*.85,soot*1.16,career ? Math.min(soot,y+age*1.73+lift) : soot,
          .62*smoothstep(age,.02,.24)*(1-smoothstep(age,.31,.7)), a+age, career?0x493e36:0x4a3543);
      }
    }
    const sparks = e.group ? 8 : 24;
    const shrink = 1 - smoothstep(age, .32, .7);
    for (let i = 0; i < sparks; i++) {
      let a = i * 2.39996 + beat * 1.1;
      const glass = flare && i % 3 !== 0;
      let r = spread * (.4 + .13 * (i % 5));
      let height = spread * (.19 + .115 * (i % 13)) - age * age * (glass ? 4.5 : 2.1);
      let hue = glass ? (i % 2 ? aqua : 0xffefe0) : sparkColors[i % sparkColors.length];
      let rise = 0, time = age, rate = 7, drop = 1.32;
      if (!flare) {
        if (style === 'peony') {
          // Evenly distribute the points over an expanding chrysanthemum.
          const latitude = 2*(i+.5)/sparks - 1;
          r = spread * Math.sqrt(1-latitude*latitude);
          height = spread * latitude - drop*age*age;
          hue = i % 4 ? shade : white;
        } else if (style === 'rings') {
          // Offset the second ring to match the answering pop.
          const inner = i % 2;
          time = Math.max(0, age - inner*novaAnswer);
          if (inner && !time) continue;
          rate = 8;
          drop = 1.12;
          a = tau*i/sparks + beat*.37;
          r = (1-Math.exp(-rate*time))*(inner ? .78 : 1.16);
          height = r*((inner ? .83 : -.49)*cos(a)+.17*sin(a)) - drop*time*time;
          hue = inner ? white : shade;
        } else if (style==='star') {
          // Eight long points with pairs of short, differently coloured
          // shoulders. Project the silhouette along the contact plane.
          a = tau*i/sparks;
          r = spread*(i%3 ? .53 : 1.35);
          height = r*cos(a)-drop*time*time;
          hue = i%3 ? novaColour(beat+2) : white;
        } else if (style==='fan') {
          // The second layer opens on the answering pop, above the first.
          const upper=i%2;
          time=age-upper*novaAnswer;
          if (time<0) continue;
          rate=8;
          drop=2.45;
          a=(i/(sparks-1)-.5)*(upper ? 1.92 : 2.8);
          r=(1-Math.exp(-rate*time))*(upper ? 1.69 : 1.26);
          height=r*cos(a)-drop*time*time;
          hue=upper ? sun : shade;
        } else if (style==='palm') {
          // Six clusters branch out from a narrow rising column.
          a = Math.floor(i/4)*tau/6+.071*(i%4)+beat*.28;
          const outer=i%4;
          r=spread*(.24+.35*outer);
          drop=3.8;
          height=spread*(1.89-.18*outer)-drop*time*time;
          hue=outer===3 ? white : outer ? shade : sun;
        } else {
          // Golden willow. Longer trailing droplets settle below the crown.
          r = spread * (1.12 + .31*sin(i*1.7));
          rise = .85+.32*cos(3*a);
          height = willow(spread,age,rise);
          hue = i % 3 === 0 ? shade : i % 2 ? white : sun;
        }
      }
      const size = (glass ? .041 : .021) * shrink * scale;
      r*=scale;
      height*=scale;
      drop*=scale;
      // A block fans the lights over the face of the panel. Keep the
      // first pop on the sim contact, and its tail on the arrival side.
      const along = (blocked ? .54 : .87)*r*sin(a), lift = r*(.18 + .14*cos(a));
      const dx = surface ? along*nz - lift*nx : r*sin(a);
      const dz = surface ? -along*nx - lift*nz : r*cos(a);
      const py = Math.max(.028, y + height*(blocked ? .64 : 1));
      if (rise && (!e.group || i%2===0) && age < .56) {
        // Sample two earlier points on the same arch. The head descends
        // while the middle of the tail is still bright above it.
        const back = .11 + .68*age, mid = (back+1)*.5;
        const h = blocked ? .64 : scale;
        // Invert the same exponential drag used by the head. Distances
        // halfway along a streak occur earlier than halfway in time.
        const by = Math.max(.028,y+willow(back*spread,-Math.log1p(-back*spread)/7,rise)*h);
        const my = Math.max(.028,y+willow(mid*spread,-Math.log1p(-mid*spread)/7,rise)*h);
        trail(x+dx,py,z+dz,x+back*dx,by,z+back*dz,.046*scale,fade,hue,Math.max(0,my-(py+by)*.5));
      } else if (!flare && !rise && time>0 && age<.56 && (!e.group || (style==='rings' ? i%4<2 : i%2===0))) {
        // Sample the delayed ring or sphere on its own clock. The lighter
        // ends cool into pinpricks while the heavy stars keep falling.
        const previous = Math.max(0,time-.145-.064*cos(a));
        const fraction = (1-Math.exp(-rate*previous))/(1-Math.exp(-rate*time));
        const h = blocked ? .64 : 1;
        const by = Math.max(.028,y + h*((height+drop*time*time)*fraction-drop*previous*previous));
        const bend = h*drop*(time-previous)**2*.25;
        const width = ((style==='palm' ? .078 : .056)+.018*sin(a+time*9))*(1-.66*time);
        trail(x+dx,py,z+dz,x+fraction*dx,by,z+fraction*dz,width*scale,fade,hue,bend);
        if (!e.group && i%3===0) {
          const shine=.5+.5*sin(25*time+a*9);
          light(gleam,x+dx,py,z+dz,.088*scale,.088*scale,fade*(.23+.63*shine),time,hue);
        }
      } else if (flare && !glass && fade && !e.group) {
        const f = .28 + age;
        trail(x+dx,py,z+dz,x+f*dx,y+f*(py-y),z+f*dz,.049,fade,sun,.35*age*age);
      } else if (glass && !e.group && i % 2 && fade > 0) {
        const glint = Math.max(0,cos(a*3 + age*23));
        if (glint > .5) light(gleam,x+dx,py,z+dz,.093,.14,glint*fade,0,white);
      }
      spark(x + dx, py, z + dz, a + age * 6, size, glass ? 1.89 : 1.74, hue, glass);
    }
  }

  // The burn rides on the moving uniform. Keep the face readable, and
  // use the existing soft sprite budget rather than per-person lights.
  function onUniform(actor: Frame['duel']['actors'][number], t:number, calm:boolean) {
    const v=actor.duel;
    if (!v?.flareCue || actor.hidden || actor.visible===false || actor.held) return;
    const fade=smoothstep(v.flareCue,0,.55);
    const heat=Math.min(3,v.flareSources?.length || 1);
    const base=(actor.level ?? 0)+(v.fall ? .22 : .83);
    const n=calm ? 5 : 7+heat*2;
    for (let i=0;i<n;i++) {
      const a=actor.yaw+i*tau/n;
      const phase=i*2.34+actor.id;
      const x=actor.x+.294*cos(a),z=actor.z+.278*sin(a);
      const y=base+.16+.175*sin(phase);
      const h=(.4+.092*heat)*(.86+.23*sin(phase+t*7.8))*fade;
      light(fire,x,y+.4*h,z,.29,h,.94*fade,phase+t*3.6,ember,calm ? 0 : .18*h);
      if (i%3===0) light(halo,x,y,z,.54,.63,.55*fade,t,sun);
      if (!calm && i%2===0) {
        const u=(t*.92+i*.37)%1;
        light(smoke,x+.18*u,y+.39+u*.91,z,.32+.53*u,.46+.39*u,.42*(1-u)*fade,phase+u,0x756960);
      }
    }
  }

  // The simulation owns the prop transform and expiry. Keep the glow on
  // the moving silhouette, without spawning another floor circle or light.
  function attachedField(zone: Zone, t: number, fade: number, calm: boolean) {
    const vehicle = zone.attached === 'vehicle';
    const yaw = zone.yaw ?? 0, sx = sin(yaw), cz = cos(yaw);
    const width = vehicle ? 1.14 : .57;
    const depth = vehicle ? 2.96 : .41;
    const top = zone.y + (vehicle ? 2.74 : 1.26);
    const n = calm ? 6 : vehicle ? 14 : 9;
    for (let i=0; i<n; i++) {
      const a = i*tau/n;
      const u = sin(a), v = cos(a);
      const k = 1/Math.max(Math.abs(u),Math.abs(v));
      const side = width*u*k, length = depth*v*k;
      const x = zone.x + side*cz + length*sx;
      const z = zone.z - side*sx + length*cz;
      const h = (vehicle ? .94 : .61) * (.83 + .24*sin(i*3.6+t*6)) * (.61+.39*fade);
      const w = (vehicle ? .64 : .36) * (calm ? 1.27 : 1);
      const y = vehicle && i%3 ? zone.y + 1.06 + .24*sin(i) : top;
      light(fire,x,y+.56*h,z,w,h,.95*fade,t*2.64+i,ember,calm ? 0 : .31*h);
      if (!(i%3)) light(halo,x,y+.21*h,z,w*1.6,h*1.4,.55*fade,t,sun);
    }
    if (calm) return;
    for (let i=0; i<5; i++) {
      const u = (t*.54+i*.2)%1;
      const a = i*2.4;
      const side = width*.72*sin(a), forward = depth*.78*cos(a);
      const x = zone.x + side*cz + forward*sx + .66*u;
      const z = zone.z - side*sx + forward*cz;
      const y = top + .41 + u*(vehicle ? 2.65 : 1.78);
      const w = (vehicle ? .67 : .4) + .68*u;
      light(smoke,x,y,z,w,w*.93,fade*.83*(1-u),t+a,0x412d38);
      spark(x,y+.08,z,a+.86*t,.022*fade*(1-u),2.45,sun);
      spark(x-.37*width*cz,y+.24,z+.37*width*sx,a,.016*fade*(1-u),1.67,ember);
    }
  }

  // Start low, spread up the panels and darken the rising smoke. The
  // response clock reduces both heat and flame height as water arrives.
  function vehicleFire(f:Fire,calm:boolean,van=false,quad=false) {
    const t=calm ? 0 : f.age;
    const c=cos(f.yaw),s=sin(f.yaw),growth=smoothstep(f.age,0,5.3);
    const fade=(1-f.suppression)*smoothstep(burnSeconds-f.age,0,1.2);
    const n=quad ? (calm ? 6 : 10) : calm ? 10 : 20;
    for (let i=0;i<n;i++) {
      const a=i*tau/n,u=sin(a),v=cos(a),k=1/Math.max(Math.abs(u),Math.abs(v));
      const side=(quad ? .55 : van ? 1.07 : 1.19)*u*k, front=(quad ? .91 : van ? 3.19 : 3.32)*v*k;
      const x=f.x+side*c+front*s,z=f.z-side*s+front*c;
      const distance=Math.hypot(x-f.startX,z-f.startZ);
      const spread=smoothstep(f.age+.35,.4*distance,.4*distance+.84);
      if (!spread) continue;
      const h=(quad ? .59 : 1)*(.86+1.57*growth)*(.91+.21*sin(i*2.4+t*6.3))*spread*fade;
      const y=(i%3 ? .61 : (quad ? 1 : van ? 2.41 : 2.76))+.13*sin(i*3.6);
      light(fire,x,y+.57*h,z,.74,h,.94*fade,t*2.9+i,ember,calm ? 0 : .31*h);
      if (i%3===0) light(halo,x,y+.23*h,z,1.32,h*1.5,.56*fade,t,sun);
      if (i%2) continue;
      const rise=(i*.37+t*.43)%1;
      const w=.67+rise*1.12+.64*growth;
      const grey=f.suppression>.3 ? 0xb8c3c7 : growth>.45 ? 0x242426 : 0x514843;
      light(smoke,x+.8*rise,(quad ? 1 : 2.8)+rise*(2.8+2*growth),z,w,w,fade*spread*(1-rise)*.9,t+a,grey);
      if (!calm) spark(x+.45*rise,y+h+rise,z,t+i,.024*fade*(1-rise),1.85,sun);
    }
  }

  function field(zone: Zone, calm: boolean, free: boolean, career:boolean) {
    const { x, z, age, life, radius } = zone;
    if (zone.kind !== 'flare' || age < 0 || age >= life) return;
    const y = Math.max(zone.y, .046);
    const t = calm ? 0 : age;
    const fade = smoothstep(life - age, 0, .56);
    // The flame front grows into the existing logical radius. No additional
    // hit tests, independent timers, lights or extra draw calls.
    const rising=career && !calm;
    const advance=rising ? .25+.75*smoothstep(t,0,.48):1;
    if (zone.attached) return attachedField(zone,t,fade,calm);
    if (rising && free && y<.2) {
      const spill=radius*advance*1.2;
      light(reflection,x,y,z,spill,spill,fade*.39,0,ember);
    }
    if (!free) {
      card.makeScale(radius, 1, radius).setPosition(x, y, z);
      emit(ring, card, color.setRGB(t * 2.4, fade, 0));
    }
    if (!calm) {
      for (let i = 0; i < 6; i++) {
        const u = (i * .167 + t * .65) % 1;
        const a = i * 2.4;
        const r = .64 * radius * advance;
        const w = .26 + .58 * u;
        light(smoke, x + r * sin(a) + u * .28, y + .31 + 1.23 * u, z + r * cos(a),
          w, w, fade * .62 * (1 - u), t + i, 0x402d41);
        if (rising) {
          const v=(u+.38)%1, size=.33+v*1.11;
          const lift=smoothstep(age,0,.82);
          light(smoke,x+r*.7*sin(a)+v*v*.74,y+.36+2.55*v*lift,z+r*.7*cos(a),
            size,Math.min(size*1.13,.36+2.55*v*lift),fade*lift*2.25*v*(1-v),i+.74*t,0x514941);
        }
        // Curl tiny coal trails through the smoke. The phase wraps at
        // zero opacity, so there is no visible reset above the flame.
        const wind = .42*u + .12*sin(7*u+i);
        const sx = x + r*cos(a) + wind, sy = y+.27+u*(.87+.68*sin(a+1)**2), sz = z+r*sin(a);
        const heat = fade * 4*u*(1-u);
        spark(sx,sy,sz,a,.015*heat,2,sun);
        trail(sx,sy,sz,sx-.12*wind,sy-.19,sz,.025,heat*.83,ember);
      }
    }
    const n = calm ? 10 : 18;
    for (let i = 0; i < n; i++) {
      const a = tau * i / n;
      const phase = i*2.4 + zone.id;
      const heat = calm ? 1 : smoothstep(t,0,.21+.094*sin(phase));
      const drift = calm ? 0 : .053*sin(phase+2.8*t);
      // Break up the perimeter into uneven patches when there is no
      // arcade floor decal. Keep the same particle count and field clock.
      const spread = free ? .51+.31*sin(phase*1.76) : .706+.072*sin(a*7);
      const r = radius*(spread+drift)*heat*advance;
      const h = (calm ? .2 : .46+.14*sin(phase+t*6)+.09*cos(a*4-t*3))*heat*(.52+.48*fade)*(rising?1.28+.37*sin(phase+.85*t):1);
      const half=rising ? h*.87 : h;
      light(fire, x + r*cos(a), y + (rising ? half : h*.73), z + r*sin(a),
        radius*(calm ? .223 : .206), half, fade*.95*heat, t*2.53+phase, ember,calm ? 0 : .22*h);
    }
  }

  return {
    clear() {
      for (const mesh of batches) {
        mesh.count = 0;
        mesh.visible = false;
      }
    },
    draw(frame: Frame, calm: boolean, offset?: T.Vector3) {
      const { zones, shots, effects } = frame.duel;
      // Prioritize grips and flights over decorative particles at capacity.
      const t = calm ? 0 : frame.elapsed ?? 0;
      carry(frame.player,frame.duel.player,t,calm,offset);
      let count = 1;
      if (frame.duel.engaged) for (const actor of frame.duel.actors) {
        if (!performing(actor)) continue;
        carry(actor,actor.duel,t,calm);
        if (++count===maxCarriers) break;
      }
      const career=!!frame.duel.player.careerLighter;
      for (const b of shots) fly(b, calm, career);
      if (frame.session?.mode==='free') for (const a of frame.duel.actors) onUniform(a,t,calm);
      for (const k of frame.session?.field?.supportKarts ?? []) if (k.fire) vehicleFire(k.fire,calm,false,true);
      if (frame.trucks) for (const truck of frame.trucks) if (truck.fire) vehicleFire(truck.fire,calm);
      const van=frame.duel.van;
      if (van?.fire) vehicleFire(van.fire,calm,true);
      if (van?.custody?.fire) vehicleFire(van.custody.fire,calm,true);
      for (const z of zones) field(z, calm,frame.session?.mode==='free',career);
      for (const e of effects) burst(e, calm, career);
      for (const mesh of batches) {
        mesh.visible = mesh.count > 0;
        if (!mesh.visible) continue;
        group.visible = true;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    },
    dispose() {
      grain.dispose();
      for (const batch of batches) {
        batch.dispose();
        batch.geometry.dispose();
        batch.material.dispose();
      }
    }
  };
}

function isSurge(kind?: string | null) {
  return kind === 'nova' || kind === 'flare';
}

function performing(actor: Frame['duel']['actors'][number]) {
  const a = actor.duel?.action;
  return !!a?.group && isSurge(a.kind) && actor.visible !== false && !actor.hidden && !actor.held;
}

function hasArt(item: { kind?: string }) {
  return isSurge(item.kind);
}

export function createSurgeFX() {
  const group = new T.Group();
  group.name = 'Revolucion · Festival magic';
  group.visible = false;
  let pool: ReturnType<typeof buildPool> | undefined;
  let disposed = false;
  return {
    group,
    update(frame: Frame, calm: boolean, offset?: T.Vector3) {
      group.visible = false;
      const d = frame.duel;
      pool?.clear();
      if (disposed || !d) return;
      if (!isSurge(d.player.action?.kind ?? d.player.selected) && !d.shots.some(hasArt) &&
          !frame.session?.field?.supportKarts?.some(k=>k.fire) && !d.van?.fire && !d.van?.custody?.fire && !frame.trucks?.some(t=>t.fire) &&
          !d.effects.some(hasArt) && !d.zones.some(hasArt) && !(d.engaged && d.actors.some(performing)) &&
          !d.actors.some((a:Frame['duel']['actors'][number])=>a.duel?.flareCue>0)) return;
      pool ??= buildPool(group);
      pool.draw(frame, calm, offset);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      group.removeFromParent();
      group.visible = false;
      group.clear();
      pool?.dispose();
      pool = undefined;
    }
  };
}
