import * as THREE from 'three';
import { isClub, batReach, staffReach, staffTip } from './arcadeGrip.mjs';
import { gripPoint, careerKits as kits, type ArcadePose, type Effect, type Kit, type Shot, type startArcade } from './arcade.mjs';

type Actor = { x: number; z: number };
type Frame = { player: Actor; duel?: ReturnType<typeof startArcade> | null };

const { sin, cos, PI } = Math;
const { smoothstep } = THREE.MathUtils;
const foam = 0xffc874, ink = 0xff1273, violet = 0xa36bff, mint = 0x5cfff1;
const colorOf = (kind: string) => kind === 'chalk' ? foam : kind === 'ink' ? ink : kind === 'bloom' ? violet : mint;
const paintDrops = [0x9735d5,0x7227ba,0xa54be8,0xbc79f2,0x652692,0xd9adfc];
// One item at each active grip, plus the live simulation's flight cap.
// Decorative dust and fragments have separate, fixed budgets.
const maxMarchers = 8, maxProps = 1 + maxMarchers + 32, maxHits = 24;
const chalkRadius = Math.min(.063, kits.chalk.radius), pebbleRadius = chalkRadius * 2 / 3;

export function chalkChip(capacity = maxProps) {
  // Displace coincident corners equally so the irregular facets stay sealed.
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const vertices = geometry.getAttribute('position');
  const colors = new THREE.BufferAttribute(new Float32Array(vertices.count * 3), 3);
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    const r = 1 + .12*sin(3*x + 4*y + 5*z) + .07*cos(7*x-4*z);
    vertices.setXYZ(i, (x+.13*y)*r, Math.max(-.59,.67*y*r), .78*z*r);
    const grain = .86 + .14*sin(7.31*Math.floor(i/3));
    const vein = Math.abs(y+.33*x+.12) < .19;
    const stone = grain * (vein ? .81 : .43);
    colors.setXYZ(i, stone, stone*.93, stone*.85);
  }
  geometry.setAttribute('color', colors);
  geometry.computeVertexNormals();
  return new THREE.InstancedMesh(geometry,
    new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.97, emissive:0x100e0b }), capacity);
}

// Rolled tin seams, pressed lid and recessed base share one surface and
// one label atlas. The same pooled can leaves the hand on the release tick.
function paintCan() {
  const profile=[
    [0,-.73],[.53,-.73],[.58,-.79],[.65,-.79],[.67,-.77],[.67,-.72],
    [.63,-.69],[.63,-.65],[.63,.65],[.63,.69],[.67,.71],[.67,.77],
    [.65,.79],[.57,.79],[.54,.74],[.49,.76],[.44,.72],[0,.72]
  ];
  const geometry=new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),24);
  const {uv}=geometry.attributes;
  for (let i=0;i<uv.count;i++) {
    const [r,y]=profile[i%profile.length];
    // Reserve narrow bands for the metal and an annulus of wet paint
    // on the lid. The flat wrapper covers most of the texture.
    uv.setY(i,y>.69 ? .93+.065*(1-r/.67) : .5+.60*y);
  }
  const w=128,h=96,pixels=new Uint8Array(4*w*h);
  for (let j=0;j<h;j++) for (let i=0;i<w;i++) {
    const u=(i+.5)/w,v=(j+.5)/h;
    const x=(u*2%1)-.5;
    const drop=(u*12%1)-.5;
    const drip=.68-.031*cos(24*PI*u)-(.09+.16*cos(6*PI*u)**2)*Math.exp(-62*drop*drop);
    let rgb=0xe9ece5;
    if (v<.10 || v>.90) rgb=v>.951 ? 0x9735d5 : 0xb3bdc6;
    else if (v<.20) rgb=0x202637;
    else if (v<.225 || v>.85) rgb=0xf5b633;
    else if (v>drip) rgb=0x8834d2;
    else if (x*x+((v-.39)*.65)**2<.005) rgb=0x5d2098;
    else if (Math.abs(x)>.16 && v<.42 && i%3===0) rgb=0x424b55;
    const k=4*(j*w+i);
    pixels[k]=rgb>>16; pixels[k+1]=(rgb>>8)&255; pixels[k+2]=rgb&255; pixels[k+3]=255;
  }
  const map=new THREE.DataTexture(pixels,w,h);
  map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=THREE.RepeatWrapping;
  map.magFilter=THREE.LinearFilter;
  map.generateMipmaps=true;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.needsUpdate=true;
  const can=new THREE.InstancedMesh(geometry,
    new THREE.MeshStandardMaterial({map,roughness:.39,metalness:.29}),maxProps);
  can.name='Kanaçe boje';
  return can;
}

// One translucent batch for clouds, stone shadows and brief motion blur.
// All three modes use column three to hold the style and opacity.
function puffMaterial() {
  return new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, toneMapped:false,
    vertexShader: `
      varying vec2 p;
      varying vec3 tint;
      varying float opacity, phase, style;
      void main(){
        p = position.xy;
        vec4 eye = modelViewMatrix * instanceMatrix[3];
        style = instanceMatrix[2].x;
        if (style > 1.5) {
          // A flat patch on the street, foreshortened by the camera.
          eye += modelViewMatrix * vec4(p.x*instanceMatrix[0].x,0.,-p.y*instanceMatrix[1].y,0.);
        } else if (style > .5) {
          vec4 tail = modelViewMatrix * vec4(instanceMatrix[0].xyz,1.);
          vec2 d = tail.xy*eye.z - eye.xy*tail.z;
          vec2 normal = vec2(-d.y,d.x) / max(.0001,length(d));
          eye = mix(tail,eye,uv.x);
          eye.xy += normal*p.y*instanceMatrix[1].y;
        } else {
          eye.xy += p * vec2(instanceMatrix[0].x,instanceMatrix[1].y);
        }
        tint = instanceColor;
        opacity = instanceMatrix[2].z;
        phase = float(gl_InstanceID)*2.4;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      varying vec2 p;
      varying vec3 tint;
      varying float opacity, phase, style;
      void main(){
        if (style > .5) {
          float r = dot(p,p);
          float a = style > 1.5 ? exp(-4.3*r) :
            smoothstep(-1.,.92,p.x)*(1.-smoothstep(.09,.86,abs(p.y)));
          gl_FragColor = vec4(tint,opacity*a*(1.-smoothstep(.72,1.,r)));
          #include <colorspace_fragment>
          return;
        }
        float angle = atan(p.y,p.x);
        float r = length(p) + .067*cos(5.*angle+phase) + .036*sin(7.*angle);
        float edge = 1.-smoothstep(.57,.89,r);
        float sheen = 1.-smoothstep(.02,.2,length(p-vec2(-.26,.36)));
        vec3 color = mix(tint,vec3(1.),.22+.15*p.y+.55*sheen);
        // Negative opacity encodes soft dust or mist in the same batch.
        if (opacity < 0.) {
          float grain = sin(17.*p.x+phase)*sin(16.*p.y+5.*p.x);
          edge = 1.-smoothstep(.04,.97,r+.062*grain);
          color = tint*(1.+.22*p.y+.085*grain);
        }
        gl_FragColor = vec4(color,edge*abs(opacity));
        #include <colorspace_fragment>
      }`
  });
}

// The quad only uses X and Y. The length of its third matrix column
// stores a transient contact's fade [0,1] a lasting Ink stamp [2] or the intensity of a shield pulse [3,4].
function rippleMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -3,
    vertexShader: `
      varying vec2 p;
      varying vec3 pigment;
      varying float fade, style;
      void main(){
        p = position.xy;
        pigment = instanceColor;
        fade = length(instanceMatrix[2].xyz);
        style = step(.9, pigment.r) * (1. - step(.14, pigment.g));
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      varying vec3 pigment;
      varying float fade, style;
      void main(){
        float a = atan(p.y, p.x);
        float r = length(p);
        float tooth = pow(max(0.,sin(a*14. + 2.*sin(a*5.))), 6.);
        float taper = .49 + .30 * tooth + .08 * sin(a*7.);
        float wet = 1. - smoothstep(taper-.05,taper+.04,r);
        float ring = 1. - smoothstep(.012,.065,abs(r - .7));
        float spark = tooth * (1. - smoothstep(.52,.96,r));
        float shape = mix(.94*ring + spark + wet*.24, wet + spark*.44, style);
        vec3 tint = mix(pigment,vec3(1.),.46*ring*(1.-style) + .23*max(0.,p.y));
        float alpha = min(1.,fade);
        if (fade > 2.5) {
          // Two soft wavefronts and a broad, low-contrast sheet of light.
          // The expanding silhouette follows the contact's clock on CPU.
          float rim = 1. - smoothstep(.014,.076,abs(r-.79));
          float echo = 1. - smoothstep(.008,.048,abs(r-.51));
          float body = 1. - smoothstep(.2,.84,r);
          shape = .68*rim + .33*echo + .26*body;
          tint = mix(pigment,vec3(1.),.8*rim);
          alpha = clamp(fade-3.,0.,1.);
        } else if (fade > 1.5) {
          float drip = length(vec2((p.x-.23)*8.,(p.y+.52)*1.21));
          float tail = length(vec2((p.x+.13)*11.,(p.y+.6)*1.04));
          float fleck = min(length(p-vec2(.64,-.53)),length(p-vec2(-.62,.52)));
          float film = min(min(drip,tail),fleck*5.7);
          shape = max(shape,1.-smoothstep(.31,.43,film));
          float glint = 1.-smoothstep(.06,.15,length(p-vec2(-.24,.19)));
          tint = mix(tint,vec3(1.,.91,.89),glint*.76);
        }
        gl_FragColor = vec4(tint,min(1.,shape) * alpha);
        #include <colorspace_fragment>
      }`
  });
}

// One flat pool and three translucent curling ribbons per bloom. The effect
// uses the zone's actual radius and lifetime so the edge never drifts.
function aurora() {
  const geometry = new THREE.PlaneGeometry(2, 2, 48, 2);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2,
    vertexShader: `
      varying vec2 p;
      varying float pulse, alpha, strand;
      void main() {
        p = position.xy;
        strand = mod(float(gl_InstanceID),4.);
        pulse = instanceColor.r;
        alpha = instanceColor.g;
        vec3 vertex = vec3(p.x,0.,-p.y);
        if (strand > .5) {
          float u = uv.x;
          float a = strand * 2.094395 + pulse * .86 + 2.52*u;
          float radius = .47 + .38*u + .08*sin(a*3.+pulse);
          float height = (.14 + .29*uv.y) * sin(3.14159*u) + .055 * (1.+cos(4.*a));
          vertex = vec3(cos(a)*radius, height, sin(a)*radius);
        }
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(vertex,1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      varying float pulse, alpha, strand;
      void main() {
        float brightness, opacity;
        if (strand < .5) {
          float r = length(p);
          if (r > 1.) discard;
          float a = atan(p.y,p.x);
          float rim = 1. - smoothstep(.012,.045,abs(r-.94));
          float wave = .5 + .5*sin(24.*r + sin(a*6. + pulse) - 2.*pulse);
          brightness = rim + wave * .37;
          opacity = (.29 + .53*rim + .18*wave) * smoothstep(0.,.08,1.-r);
        } else {
          brightness = .6 + .3*sin(p.x*12.+pulse) + .1*p.y;
          opacity = (1.-p.x*p.x) * (1.-p.y*p.y) * .56;
        }
        vec3 tint = mix(vec3(.27,.027,1.),vec3(.53,1.,.97),brightness*brightness);
        gl_FragColor = vec4(tint,opacity*alpha);
        #include <colorspace_fragment>
      }`
  });
  material.forceSinglePass = true;
  return new THREE.InstancedMesh(geometry, material, 6*4);
}

function panelMaterial(glass: boolean) {
  return new THREE.ShaderMaterial({
    transparent: glass, depthWrite: !glass, toneMapped: false,
    uniforms: { glass: { value: glass } },
    vertexShader: `
      varying vec2 panel;
      varying float light;
      void main() {
        panel = uv;
        light = .73 + .22*normal.y + .06*normal.x;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      uniform bool glass;
      varying vec2 panel;
      varying float light;
      void main() {
        vec2 p = abs(panel * 2. - 1.);
        float edge = max(p.x,p.y);
        vec3 accent = glass ? vec3(.04,.86,.95) : vec3(1.,.55,.035);
        vec3 body = glass ? vec3(.21,.54,.77) : vec3(.036,.066,.108);
        float shine = smoothstep(.8,.98,sin((panel.x-.46*panel.y)*16.));
        float chevron = step(.5,fract((panel.x + panel.y*.62)*10.));
        float band = 1.-smoothstep(.04,.052,abs(p.y - .77));
        vec3 color = mix(body + .055*shine,accent,band*chevron);
        color = mix(color,accent,step(.94,edge));
        gl_FragColor = vec4(color*light,glass ? min(1., .22+.18*shine+band*chevron+step(.94,edge)) : 1.);
        #include <colorspace_fragment>
      }`
  });
}

export function createArcadeEffects() {
  const group = new THREE.Group();
  group.visible = false;
  group.name = 'Revolucion · arcade';
  const chalk = chalkChip();
  const paint = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12),
    new THREE.MeshStandardMaterial({ color: ink, roughness: .14, metalness: .24, emissive: 0x93003b }), maxProps);
  const pod = paintCan();
  const puffs = new THREE.InstancedMesh(new THREE.PlaneGeometry(2,2),puffMaterial(),16*6+8*2);
  puffs.name = 'Arcade · colour puffs';
  const rings = new THREE.InstancedMesh(new THREE.TorusGeometry(1, .062, 6, 36),
    new THREE.MeshBasicMaterial({ toneMapped: false }), 201 + (maxMarchers+1)*2);
  // One billboard batch for all luminous arcade items. The halo follows
  // the item's centre while the solid geometry keeps its own orientation.
  const lights = new THREE.InstancedMesh(new THREE.PlaneGeometry(2,2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 p;
      varying vec3 glow;
      void main() {
        p = position.xy;
        vec4 eye = modelViewMatrix * instanceMatrix[3];
        eye.xy += p*length(instanceMatrix[0].xyz);
        glow = instanceColor;
        gl_Position = projectionMatrix*eye;
      }`,
    fragmentShader: `
      varying vec2 p;
      varying vec3 glow;
      void main() {
        float d = dot(p,p);
        gl_FragColor = vec4(glow,.66 * exp(-5.*d)*(1.-smoothstep(.61,1.,d)));
        #include <colorspace_fragment>
      }`
  }), maxProps);
  const flecks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),
    new THREE.MeshBasicMaterial({ toneMapped: false }), 16*24 + 8*4);
  const ripple = new THREE.InstancedMesh(new THREE.PlaneGeometry(2,2), rippleMaterial(), maxHits*2+201+3);
  ripple.name = 'Arcade · pigment';
  ripple.material.forceSinglePass = true;
  const pools = aurora();
  const box = new THREE.BoxGeometry();
  const solid = new THREE.InstancedMesh(box, panelMaterial(false), 2);
  const pane = new THREE.InstancedMesh(box, panelMaterial(true), 2);
  const clubs:Partial<Record<'bat'|'staff',THREE.InstancedMesh>>={};
  function getClub(kind:'bat'|'staff') {
    const existing=clubs[kind];
    if (existing) return existing;
    const bat=kind==='bat';
    // Origin at the trailing grip, +Y along the visible wood. Match the
    // actual swept reach rather than centring a prop on the player's chest.
    const shaftGeometry=bat ? new THREE.LatheGeometry([
      [0,-.115],[.024,-.115],[.024,-.095],[.014,-.082],[.014,.22],
      [.02,.41],[.038,.6],[.04,.775],[.036,.8],[.025,.815],[0,batReach]
    ].map(([r,y])=>new THREE.Vector2(r,y)),18) :
      new THREE.CylinderGeometry(.018,.021,staffReach+.13,14,12).translate(0,(staffReach-.13)/2,0);
    const wood=shaftGeometry.getAttribute('position');
    const grain=new THREE.BufferAttribute(new Float32Array(wood.count*3),3);
    for (let i=0;i<wood.count;i++) {
      const angle=Math.atan2(wood.getX(i),wood.getZ(i));
      const y=wood.getY(i);
      const light=.79+.08*cos(angle*5+y*2)+.06*sin(angle*3-y)+.065*cos(y*10);
      if (bat && y<.20) grain.setXYZ(i,.055,.052,.05);
      else grain.setXYZ(i,light,light*.86,light*.68);
    }
    shaftGeometry.setAttribute('color',grain);
    const shaft=new THREE.InstancedMesh(shaftGeometry,
      new THREE.MeshStandardMaterial({color:0xdeae77,roughness:.67,vertexColors:true}),1);
    shaft.name=bat ? 'Career · Shkop bejsbolli':'Career · Bisht lopate';
    shaft.frustumCulled=false;
    shaft.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    shaft.count=0;
    group.add(shaft);
    batches.push(shaft);
    return clubs[kind]=shaft;
  }
  const axis=new THREE.Vector3(),up=new THREE.Vector3(0,1,0);
  const batches: THREE.InstancedMesh<THREE.BufferGeometry,THREE.Material>[] = [chalk, paint, pod, flecks, ripple, pools, solid, pane, rings, lights, puffs];
  const pose = new THREE.Object3D(), color = new THREE.Color();
  const trace = new THREE.Matrix4();
  // An instanced bound computed on the first frame is stale once objects
  // move. The scene's depth test still occludes all particles behind props.
  for (const batch of batches) {
    batch.frustumCulled = false;
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    batch.count = 0;
    group.add(batch);
  }

  function put(mesh: THREE.InstancedMesh, tint?: THREE.Color) {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    pose.updateMatrix();
    mesh.setMatrixAt(mesh.count, pose.matrix);
    if (tint) mesh.setColorAt(mesh.count, tint);
    mesh.count++;
  }

  // Hand and street instances use the same chip geometry and lighting.
  let pebbles = false;
  function show(kind: Kit, charge: number, held = false) {
    const radius = kits[kind].radius;
    if (kind === 'chalk' || (kind === 'ink' && pebbles)) {
      pose.scale.setScalar(kind === 'ink' ? pebbleRadius : chalkRadius);
      put(chalk);
      return;
    }
    if (kind === 'pad') {
      pose.scale.setScalar(radius * .8);
      put(rings,color.setHex(mint));
      pose.scale.setScalar(radius * .64);
      put(rings,color.setHex(0xecffb9));
    } else if (kind === 'ink') {
      pose.scale.setScalar(radius * (held ? .49 + .13*charge : .62));
      put(paint);
    } else {
      pose.scale.setScalar(radius);
      put(pod);
      return;
    }
    pose.scale.setScalar(kind === 'pad' ? .39 : .17 + .04*charge);
    put(lights,color.setHex(colorOf(kind)));
  }

  // The marchers have no physical panel on their rig. Make their guard
  // window readable in the same plane as the virtual collision surface.
  function guardRing(actor: Actor, state: ArcadePose) {
    if (!(state.guard > .2) || state.fall) return;
    const angle = state.facing;
    pose.position.set(actor.x+.37*sin(angle),.77+.34*state.guard,actor.z-.37*cos(angle));
    pose.rotation.set(0,-angle,0);
    pose.scale.set(.36,.57,.08);
    put(rings,color.setHex(0x8eefff));
  }

  // Status belongs to the simulation actor, never the pooled crowd model.
  // Marks do not occupy a transient impact slot or restart its particles.
  function lastingPaint(duel: NonNullable<Frame['duel']>) {
    color.setHex(ink);
    for (const a of duel.actors) {
      const p = a.duel;
      if (!p?.painted || a.held || a.hidden || a.visible === false || p.fall ||
          a.state === 'stumble' || a.state === 'recover') continue;
      const yaw = a.yaw ?? -p.facing;
      const guard = p.guard ?? 0;
      const panel = a.unit === 'fnsh' && !p.panelDown && !p.action && !p.reach;
      const depth = panel ? .364 + .044*guard : .214;
      const h = panel ? 1.14 + .16*(a.shield ?? 0) + .092*guard : 1.36;
      pose.position.set(a.x - sin(yaw)*depth,h,a.z - cos(yaw)*depth);
      pose.rotation.set(0,yaw,0);
      pose.scale.set(panel ? .296 : .22,panel ? .312 : .21,2);
      put(ripple,color);
    }
    const craft = duel.drone;
    if (!craft?.active || !craft.painted) return;
    const sn = sin(craft.yaw), cs = cos(craft.yaw);
    pose.scale.set(.25,.168,2);
    for (let i=0; i<2; i++) {
      const depth = i ? .252 : -.233;
      pose.position.set(craft.x+sn*depth,craft.y,craft.z+cs*depth);
      pose.rotation.set(0,craft.yaw,0);
      put(ripple,color);
    }
    pose.rotation.set(PI/2,0,0);
    pose.position.set(craft.x,craft.y-.387,craft.z);
    pose.scale.set(.15,.145,2);
    put(ripple,color);
  }

  function held(actor: Actor, state: ArcadePose, calm: boolean, offset?: THREE.Vector3) {
    const { action, facing } = state;
    const kind = action?.kind ?? state.selected;
    if (!kind || state.gloveBusy || kind === 'nova' || kind === 'flare' || state.fall || state.reach || state.guard > .2) return;
    if (isClub(kind)) {
      if (!state.ammo[kind]) return;
      const hand=gripPoint(actor,state),tip=staffTip(hand,state);
      pose.position.set(hand.x,hand.y,hand.z);
      if (offset) pose.position.add(offset);
      pose.quaternion.setFromUnitVectors(up,axis.set(tip.x-hand.x,tip.y-hand.y,tip.z-hand.z).normalize());
      pose.scale.setScalar(1);
      put(getClub(kind));
      return;
    }
    if (kind !== 'pad' && (action?.spent || !state.ammo[kind])) return;
    const point = gripPoint(actor,state);
    pose.position.set(point.x, point.y, point.z);
    if (offset) pose.position.add(offset);
    const t = calm ? 0 : action?.age ?? 0;
    pose.rotation.set(kind === 'pad' ? -.16 : .21, -facing, kind==='bloom' ? -.12+t*.85 : t*2);
    show(kind, action?.charge ?? 0, true);
  }

  function traceCard(mode:number,tint:number) {
    if (puffs.count>=puffs.instanceMatrix.count) return;
    trace.elements[8] = mode;
    puffs.setMatrixAt(puffs.count,trace);
    puffs.setColorAt(puffs.count,color.setHex(tint));
    puffs.count++;
  }

  // The body remains a single lit mesh. A short exposure and a diffuse
  // ground shadow make its path and rebound visible against busy scenery.
  function stoneTrace(item: Shot, size:number) {
    const {x,y,z,vx,vy,vz,age,gravity=0} = item;
    const ground = 1-smoothstep(y,.12,1.9);
    if (ground>0) {
      const radius = size*(2.25+2.7*y);
      trace.makeScale(radius,radius*.83,.58*ground).setPosition(x,.037,z);
      traceCard(2,0x1b1816);
    }
    if (item.resting || !age) return;
    const exposure = Math.min(age,.034,.62/(Math.hypot(vx,vy,vz)||1));
    const tailY = y-vy*exposure-.5*gravity*exposure**2;
    trace.makeScale(x-vx*exposure,size,.63).setPosition(x,pose.position.y,z);
    trace.elements[1] = tailY;
    trace.elements[2] = z-vz*exposure;
    traceCard(1,0xc6b8a6);
  }

  function shot(item: Shot, calm: boolean) {
    const { x, y, z, age, kind } = item;
    if (age<0 || age>=item.life) return;
    const t = calm ? 0 : age;
    pose.position.set(x, y, z);
    const chip = kind === 'chalk' || (kind === 'ink' && pebbles);
    if (chip) {
      // Follow the simulated rebound. Ease the smaller chip down to the
      // pavement at contact without moving its gameplay collider.
      const r = kits[kind].radius;
      const size = kind === 'ink' ? pebbleRadius : chalkRadius;
      pose.position.y -= (r-size*.8)*(1-smoothstep(y,r,r+.18));
      const speed = kind==='ink' ? 23 : 16;
      pose.rotation.set(.21-t*speed,Math.atan2(-item.vx,-item.vz)+t*3,.52+t*9,'YXZ');
      if (!calm) stoneTrace(item,size);
    } else pose.rotation.set(t*8, t*5, .52+t*4);
    show(kind, 0);
    if (chip) pose.rotation.set(0,0,0,'XYZ');
    if (calm || item.resting) return;
    color.setHex(colorOf(kind));
    for (let i = 1; i <= 4; i++) {
      const lag = i * .008;
      if (age <= lag) break;
      pose.position.set(x-item.vx*lag, y-item.vy*lag-.5*(item.gravity??0)*lag*lag, z-item.vz*lag);
      if (chip) {
        // A few mineral grains peel off the stone in the slipstream.
        // Keep them small, irregular and cooler than the flame sparks.
        const angle = i*2.4 + (item.action?.id ?? 0);
        const width = (5-i)*(kind==='ink' ? .0017 : .0025);
        pose.position.x+=lag*1.34*sin(angle);
        pose.position.y+=lag*(1.42*cos(angle)-4.9*lag);
        pose.position.z-=lag*1.34*sin(angle+.68);
        pose.rotation.set(angle+t*8,angle,angle-t*11);
        pose.scale.set(width,width*1.5,width*.68);
        color.setHex(i%2 ? 0xa9937e : 0xe0d6c7);
      } else pose.scale.setScalar((5-i)*.017);
      if (kind === 'bloom') color.setHex(paintDrops[i]);
      put(flecks,color);
      if (kind === 'bloom' && i%2 === 0) {
        pose.rotation.set(0,0,0);
        pose.scale.set(.087,.067,.29);
        put(puffs,color);
      }
    }
  }

  // A cue's own clock drives the entire pop. No new emitters or random
  // particles during pause, and nothing left behind after cue expiry.
  function puff(hit: Effect, mist: boolean, calm: boolean, scale: number) {
    const { x, y, z, age, id } = hit;
    const u = Math.min(1, age/(mist ? .32 : .43));
    if (u >= 1) return;
    const spread = calm ? .48 : 1-(1-u)*(1-u);
    const opacity = (mist ? .59 : .74)*(1-smoothstep(u,.18,1));
    const count = calm ? 1 : mist ? 4 : 6;
    pose.rotation.set(0,0,0);
    for (let i=0; i<count; i++) {
      const a = id*1.38+i*2.39996;
      const r = scale*spread*(i ? .31+.04*i : 0);
      const size = scale*(.13+.19*spread)*(i%2 ? .81 : 1);
      pose.position.set(x+r*cos(a), y+scale*spread*(.2+.07*(i%3)), z+r*sin(a));
      pose.scale.set(size*1.12,size,mist ? -opacity : opacity);
      put(puffs,color.setHex(mist ? (i%2 ? 0xd78e51 : 0x884323) : paintDrops[i]));
    }
  }

  function paintSplash(hit: Effect, calm: boolean) {
    const { x, y, z, age, id, material } = hit;
    const shield = material === 'shield';
    const scale = shield ? .48 : material === 'metal' || material === 'glass' ? 1.28 : .84;
    // Keep a wet patch on the actual contact plane. Even the reduced
    // motion profile keeps this cue without the flying droplets.
    if (!shield) {
      const flat=material==='asphalt';
      const radius=.37*scale*(calm ? 1 : .32+.68*smoothstep(age,0,.13));
      const yaw=hit.nx || hit.nz ? Math.atan2(hit.nx ?? 0,hit.nz ?? 0) : Math.atan2(-hit.dx,-hit.dz);
      pose.rotation.set(flat ? -PI/2 : 0,flat ? 0 : yaw,0);
      pose.position.set(x,flat ? y+.014 : y,z);
      pose.scale.set(radius,radius*(flat ? .95 : 1.1),2);
      put(ripple,color.setHex(0x933bdb));
    }
    puff(hit,false,calm,scale);
    if (calm) return;
    const fade = 1-smoothstep(age,.24,shield ? .47 : .7);
    if (!fade) return;
    const spread = 1-Math.exp(-age*7);
    for (let i=0; i<(shield ? 10 : 24); i++) {
      const a = 2.39996*i + id*1.73;
      const r = (.29+.13*(i%6))*spread;
      const h = (.57+.17*(i%5))*spread - 3.2*age*age;
      const size = (.022+.008*(i%3))*fade*scale;
      pose.position.set(x+scale*r*cos(a), Math.max(.03,y+h*scale), z+scale*r*sin(a));
      if (i%4 === 0) {
        pose.rotation.set(.3, -a, a);
        pose.scale.set(size*.56,size*3.9,size*.56);
        color.setHex(0xdcaaff);
      } else {
        pose.rotation.set(a+age*12, age*8+a, a+age*4);
        pose.scale.set(size,size*1.48,size*.91);
        color.setHex(paintDrops[i%paintDrops.length]);
      }
      put(flecks,color);
    }
  }

  // The first-contact plane is also used for Flaka and Nova. Draw the
  // ripple in the shared pigment batch, once, before their festival art.
  function panelWave(hit: Effect & {nx?:number; nz?:number}, calm: boolean) {
    const {age,x,y,z} = hit;
    if (age<0 || age>=.34) return;
    const yaw = Math.atan2(hit.nx ?? hit.dx,hit.nz ?? hit.dz);
    const phase = Math.min(1,age/.34);
    const radius = calm ? .223 : .092+.323*(1-(1-phase)**3);
    pose.position.set(x,y,z);
    pose.rotation.set(0,yaw,0);
    pose.scale.set(radius,radius*1.08,3+1-smoothstep(phase,.14,1));
    put(ripple,color.setHex(hit.kind==='bloom' ? 0xbc79f2 : 0x83deff));
  }

  // Roll along the surface tangent. Widen against the pavement and
  // bias dust away from a vertical panel, following the original contact.
  function chalkDust(hit: Effect & { nx?: number; nz?: number }, floor: boolean, fade: number) {
    const { x,y,z,age,id,material } = hit;
    const nx = hit.nx || hit.nz ? hit.nx ?? 0 : hit.dx;
    const nz = hit.nx || hit.nz ? hit.nz ?? 0 : hit.dz;
    const spread = 1-Math.exp(-age*8.7);
    const size = (material==='shield' ? .69 : floor ? 1.12 : .91)*(hit.pebble ? .73 : 1);
    const radius = size*(.09+.21*spread);
    const count = hit.group ? 2 : floor ? 5 : 4;
    pose.rotation.set(0,0,0);
    for (let i=0; i<count; i++) {
      const a = id*1.7 + i*2.4;
      const side = radius*sin(a);
      const r = (.23+.12*cos(a))*spread;
      const drift = spread*(.13+.055*i)*size;
      const dx = floor ? side+hit.dx*drift : side*nz-r*nx;
      const dz = floor ? radius*cos(a)+hit.dz*drift : -side*nx-r*nz;
      const dy = floor ? (.06+.04*i)*spread : radius*.87*cos(a)+.37*age;
      pose.position.set(x+dx,Math.max(.04,y+dy),z+dz);
      pose.scale.set(1.15*radius,radius*(floor ? .63 : .96),-.54*fade);
      put(puffs,color.setHex(i%2 ? 0xf5eee5 : 0xb7aa98));
    }
  }

  function burst(hit: Effect & {variant?:string;nx?:number;nz?:number}, calm: boolean, duel: ReturnType<typeof startArcade>) {
    const { x, y, z, age, material, result, id } = hit;
    const kind = hit.pebble ? 'chalk' : hit.kind;
    if (result === 'interrupted' || !material || age<0) return;
    if (hit.variant === 'mist') return puff(hit,true,calm,.48);
    if (kind === 'bloom') return paintSplash(hit,calm);
    const floor = material === 'asphalt' || y < .12;
    const soft = material === 'body' && kind !== 'ink';
    const hard = material === 'metal' || material === 'glass';
    const tint = kind==='ink' ? ink : material==='shield' ? mint :
      material==='glass' ? 0x94eeff : material==='metal' ? 0xffd793 :
      soft ? 0xf2e5cb : material==='asphalt' ? 0xa09888 : 0xdccbb0;
    const radius = (kind === 'ink' ? .265 : soft ? .19 : hit.pebble ? .23 : .32) * (calm ? 1 : .32 + .68*smoothstep(age, 0, .16));
    const fade = 1-smoothstep(age, .11, soft ? .29 : material==='shield' ? .34 : .7);
    const mark = hit.paint;
    let yaw = mark?.panelZ != null ? 0 : hit.nx || hit.nz ?
      Math.atan2(hit.nx ?? 0,hit.nz ?? 0) : Math.atan2(-hit.dx, -hit.dz);
    const elevation = mark ? .045 : floor && kind==='chalk' ? .042 : Math.max(y,.053);
    pose.position.set(x, floor ? elevation : y, mark?.panelZ ?? z);
    if (mark && hit.target != null) {
      const actor = duel.actors[hit.target];
      if (!actor || actor.hidden || actor.visible === false || actor.held || actor.duel.fall) return;
      if (material === 'shield' && actor.duel.guard <= .2) return;
      // Follow both translation and rotation, keeping the short-lived
      // flecks at the original point while the colour travels with the rig.
      const turn = mark.facing - actor.duel.facing;
      const dx = x - mark.x, dz = z - mark.z;
      const depth = material === 'shield' ? .86 : .76;
      pose.position.x = actor.x + depth * (cos(turn)*dx + sin(turn)*dz);
      pose.position.z = actor.z + depth * (cos(turn)*dz - sin(turn)*dx);
      yaw += turn;
    }
    pose.rotation.set(floor ? -PI/2 : 0, floor ? 0 : yaw, id*2.4);
    pose.scale.set(radius, radius, mark ? 1-smoothstep(age, mark.life-.47, mark.life) : fade);
    color.setHex(tint);
    if ((material!=='shield' || mark) && (mark || fade)) put(ripple,color);
    if (calm || !fade) return;
    if (kind==='chalk' && !soft) {
      chalkDust(hit,floor,fade);
      color.setHex(tint);
    }
    const count = soft ? 4 : hit.group ? 6 : 12;
    for (let i = 0; i < count; i++) {
      const a = 2.39996*i + id*1.73;
      const r = (.22 + (i%5)*.093) * (1-Math.exp(-age*8)) * (soft ? .42 : 1);
      const lift = r * ((hard ? .55 : .95) + .41*cos(4*a)) - 3.4*age*age;
      const mineral = kind==='chalk' && !soft;
      const size = (.014 + .008*(i%3))*fade*(hit.pebble ? .74 : 1);
      let vx=cos(a), vz=sin(a);
      // Scatter fragments back into the visible half-space, never
      // through the support panel. Surface normals point inward.
      if (hit.nx || hit.nz) {
        const nx=hit.nx ?? 0, nz=hit.nz ?? 0;
        const back=2*Math.max(0,vx*nx+vz*nz);
        vx-=nx*back;
        vz-=nz*back;
      }
      let height=y+lift, distance=r;
      if (mineral && floor) {
        // Small chips skip once along the approach direction and settle.
        // The large stone itself continues to use the simulated rebound.
        const rise = .96+.25*(i%5);
        const contact = rise/4.9;
        const after = Math.max(0,age-contact);
        height = size + Math.max(0,after ? after*(.36*rise-4.9*after) : age*(rise-4.9*age));
        distance = (1.05+.29*(i%4))*(Math.min(age,contact)+.43*Math.min(after,.36*contact));
        vx+=.54*hit.dx;
        vz+=.54*hit.dz;
      }
      pose.position.set(x+distance*vx,Math.max(size,height),z+distance*vz);
      pose.rotation.set(a, age*7, a + age*4);
      pose.scale.set(size, size*(hard ? 3.1 : kind === 'ink' ? 1.24 : 1.8),size);
      put(flecks,color);
    }
  }

  function publish() {
    group.visible = false;
    for (const batch of batches) {
      batch.visible = batch.count > 0;
      if (!batch.visible) continue;
      group.visible = true;
      batch.instanceMatrix.needsUpdate = true;
      if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
    }
  }

  return {
    group,
    // Travel shares the display batches, never old walls, targets or effects.
    carry(player: Actor, pose: ArcadePose, small: boolean, calm: boolean, offset?: THREE.Vector3) {
      for (const mesh of batches) mesh.count = 0;
      pebbles = small;
      held(player,pose,calm,offset);
      publish();
    },
    update({duel,player}: Frame, calm: boolean, offset?: THREE.Vector3) {
      for (const mesh of batches) mesh.count = 0;
      group.visible = !!duel;
      if (!duel) return;
      pebbles = duel.pebbles;
      held(player,duel.player,calm,offset);
      if (duel.player.selected) guardRing(player,duel.player);
      if (duel.engaged || duel.partner >= 0) for (const actor of duel.actors) {
        if (actor.faction === 'marcher' && actor.visible !== false && !actor.held && !actor.hidden && actor.duel)
          guardRing(actor,actor.duel);
      }
      let pads = 0, participants = 0;
      if (duel.engaged) for (const actor of duel.actors) {
        const a = actor.duel?.action;
        if (!a || actor.visible === false || actor.hidden || actor.held) continue;
        // The officer's wrist carries the baton or spray. Keep the hit
        // feedback, but never draw a second floating pad over the grip.
        if (actor.faction === 'police' && (a.variant === 'jab' || a.variant === 'mist')) continue;
        if (a.kind==='pad' ? pads++>=4 : !a.group || participants++>=maxMarchers) continue;
        held(actor,actor.duel,calm);
      }
      for (const item of duel.shots) if (item.kind !== 'nova' && item.kind !== 'flare') shot(item,calm);
      for (const hit of duel.effects) {
        if (hit.material==='shield' && hit.result==='blocked') panelWave(hit,calm);
        if (hit.kind!=='nova' && hit.kind!=='flare') burst(hit,calm,duel);
      }
      lastingPaint(duel);
      pose.rotation.set(0,0,0);
      for (const zone of duel.zones) {
        if (zone.kind === 'flare' || zone.age < 0 || zone.age >= zone.life) continue;
        pose.position.set(zone.x, Math.max(.045,zone.y), zone.z);
        pose.scale.setScalar(zone.radius);
        const fade = smoothstep(zone.life-zone.age,0,.5);
        color.setRGB(calm ? 0 : zone.age*2.35, fade, 0);
        for (let i=0; i<4; i++) put(pools,color);
      }
      for (const wall of duel.walls) {
        pose.position.set((wall.minX+wall.maxX)/2, (wall.minY+wall.maxY)/2, (wall.minZ+wall.maxZ)/2);
        pose.scale.set(wall.maxX-wall.minX, wall.maxY-wall.minY, wall.maxZ-wall.minZ);
        put(wall.material === 'glass' ? pane : solid);
      }
      publish();
    },
    dispose() {
      group.removeFromParent();
      group.clear();
      pod.material.map?.dispose();
      for (const batch of batches) {
        batch.dispose();
        if (batch !== pane) batch.geometry.dispose();
        batch.material.dispose();
      }
    }
  };
}
