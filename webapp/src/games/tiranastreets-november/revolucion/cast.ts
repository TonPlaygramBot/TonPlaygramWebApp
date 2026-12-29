import { marchPalette, protestPalette } from './marchPalette.mjs';
import { crowdWardrobe, loadVolunteer } from './crowdWardrobe';
import { marcherFaces } from './marcherFace';
import { marcherClips } from './marcherClips';
import { flagCloth } from './flagCloth';
import { createArcadePose } from './arcadePose';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadCityAssetBytes } from '../cityAssetBytes.mjs';
import { humanoidBones, solveHumanoidLimb } from '../street-career/humanoidRig.mjs';
import { disposeWeaponResources as releaseModels } from '../weaponModelResources';
import { createCheerBat } from './cheerBat';
import { cheerDuration, cheerPulse } from './cheer.mjs';
import { droneRestY, type createDroneState } from './streetStatus.mjs';

type Role = 'marcher' | 'reporter' | 'deputy';
type Point = [number, number, number];
const ink = 0x171728, scarlet = 0xee2334, cream = 0xfff6dc;

function model() {
  const parts: THREE.BufferGeometry[] = [];
  function add(shape: THREE.BufferGeometry, color: number, at: Point, angle: Point = [0,0,0]) {
    shape.rotateX(angle[0]).rotateY(angle[1]).rotateZ(angle[2]).translate(...at);
    const tint = new THREE.Color(color);
    const colors = new Float32Array(shape.getAttribute('position').count * 3);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    shape.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(shape);
  }
  function box(color: number, at: Point, size: Point, angle?: Point) {
    add(new THREE.BoxGeometry(...size), color, at, angle);
  }
  function round(color: number, at: Point, [w,h,d]: Point, taper = 1, angle?: Point) {
    const geometry = new THREE.CylinderGeometry(.54*taper, .54, h, 8, 1, false, Math.PI/8);
    add(geometry.scale(w,1,d), color, at, angle);
  }
  function prop() {
    const group = new THREE.Group();
    group.add(new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshLambertMaterial({vertexColors:true})));
    return group;
  }
  return { box, round, prop };
}

function placard(label: string, background: string, color: string, w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = background;
  ctx.fillRect(0,0,512,144);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.font = '900 92px sans-serif';
  ctx.fillText(label,256,78,475);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.PlaneGeometry(w,h);
  const geometry = mergeGeometries([face, face.clone().rotateY(Math.PI)])!;
  return new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({map}));
}

function pressCamera() {
  const {box, round, prop} = model();
  box(ink,[0,0,0],[.19,.186,.393]);
  round(0x28344a,[0,0,-.221],[.151,.11,.151],1,[Math.PI/2,0,0]);
  round(0x68c8f1,[0,0,-.28],[.112,.016,.112],1,[Math.PI/2,0,0]);
  box(scarlet,[0,.102,-.11],[.048,.021,.042]);
  return prop();
}

const jackets = [0xffecd1,0xb34037,0x487b9c,0x25625b,0xc98334,0x9f2949,0x23354f,0x8c7699];
const skins = [0xf4ab78,0xf4c497,0xb7784e,0xd79867];
const hair = [0x271c22,0x5b3931,0x241d25,0x907460];
const slots = ['Skin', 'Suit', 'Trousers', 'Hair', 'Tie', 'White', 'Eye', 'Black'];

function wardrobe(index: number, formal = false) {
  const jacket = formal && index === 1 ? 0x343345 : index === 8 ? 0x17689f : jackets[index];
  const shirt = [1, 3, 6, 8].includes(index) ? cream : jacket;
  const colors = [skins[index % 4], jacket, [0x223449,0x554641,0x222331][index % 3],
    hair[(index * 3) % 4], index === 6 ? 0x2a3041 : shirt, shirt, ink, 0x251d26];
  if (formal) {
    colors[2] = jacket;
    colors[4] = index === 6 ? 0xe84042 : ink;
    colors[5] = cream;
  }
  return marchPalette(colors);
}

// Soften the original flat triangles without joining eyes, face or fabric
// across material boundaries or changing the weights used by animation.
function shadeGarment(g:THREE.BufferGeometry, slot:string) {
  const {position:p,uv,normal:n}=g.attributes;
  const soft=slot==='Skin'?.76:slot==='Hair'?.55:.39;
  const u=(slots.indexOf(slot)+.5)/slots.length;
  const merged=new Map<number,THREE.Vector3>();
  const key=(i:number)=>Math.round(p.getX(i)*10000)+32768*(Math.round(p.getY(i)*10000)+32768*Math.round(p.getZ(i)*10000));
  const v=new THREE.Vector3();
  for (let i=0;i<p.count;i++) {
    const id=key(i);
    let total=merged.get(id);
    if (!total) merged.set(id,total=new THREE.Vector3());
    total.add(v.fromBufferAttribute(n,i));
  }
  for (const total of merged.values()) total.normalize();
  for (let i=0;i<p.count;i++) {
    const total=merged.get(key(i))!;
    v.fromBufferAttribute(n,i);
    if (v.dot(total)>.1) v.lerp(total,soft).normalize();
    n.setXYZ(i,v.x,v.y,v.z);
    const y=p.getY(i), x=Math.abs(p.getX(i)), z=p.getZ(i);
    let shade=.5;
    if (slot==='Suit' || slot==='White') {
      const hem=Math.min(1,Math.abs(y-1.033)*18);
      const collar=y>1.42 && x<.13 ? Math.min(1,(y-1.42)*8) : 0;
      shade+=.055*Math.cos(y*51+x*12)-.23*(1-hem)-.24*collar;
    } else if (slot==='Skin') {
      shade+=.07*v.z-.32*THREE.MathUtils.smoothstep(y,1.703,1.773);
      if (x<.1 && y<1.573) shade-=.23;
    } else if (slot==='Hair') shade+=.085*Math.sin(x*132+z*85)+.05*v.y;
    else if (slot==='Trousers') shade+=.04*Math.sin(y*38+x*19)-.21*THREE.MathUtils.smoothstep(y,.92,1.04);
    uv.setXY(i,u,shade);
  }
}

// The ten Quaternius primitives share one bind pose and skeleton. Combine them
// into one draw per person. Palette UVs keep the geometry shared across outfits.
function prepareBody(source: THREE.Group, owned: THREE.Object3D[], volunteer?: THREE.Group) {
  const meshes: THREE.SkinnedMesh[] = [];
  source.traverse(o => { if (o instanceof THREE.SkinnedMesh) meshes.push(o); });
  const parts = meshes.map(mesh => {
    const name = (mesh.material as THREE.Material).name;
    const slot = mesh.name === 'Suit_Legs' ? 'Trousers' : name === 'Eyebrows' ? 'Hair' : name;
    const geometry = mesh.geometry;
    geometry.deleteAttribute('color');
    shadeGarment(geometry,slot);
    mesh.removeFromParent();
    owned.push(mesh);
    return geometry;
  });
  const palette = Array.from({length:9}, (_,i) => wardrobe(i));
  const protest = Array.from({length:8},(_,i)=>protestPalette(i,skins[i%4],hair[(i*3)%4],ink));
  const body = new THREE.SkinnedMesh(mergeGeometries(parts)!, palette[0]);
  // Palettes can be detached when a camera cut replaces an entire row.
  owned.push(new THREE.Mesh(body.geometry,[...palette,...protest]));
  body.name = 'Marcher';
  body.bind(meshes[0].skeleton, meshes[0].bindMatrix);
  body.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,1,0),1.3);
  source.add(body);

  // Give some marchers and the reporter longer hair using the same head rig.
  const hairPart = meshes.findIndex(m => (m.material as THREE.Material).name === 'Hair');
  body.geometry.userData.hair={
    start:parts.slice(0,hairPart).reduce((n,g)=>n+g.getAttribute('position').count,0),
    count:parts[hairPart].getAttribute('position').count
  };
  const longer = parts[hairPart].clone();
  const pos = longer.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const back = 1 - THREE.MathUtils.smoothstep(pos.getZ(i), -.025, .085);
    const fall = back * (1 - THREE.MathUtils.smoothstep(pos.getY(i), 1.62, 1.8));
    pos.setY(i, pos.getY(i) - .245 * fall);
    pos.setZ(i, pos.getZ(i) - .066 * fall);
  }
  const portraits = marcherFaces(volunteer,body.skeleton,parts,
    meshes.map(mesh => (mesh.material as THREE.Material).name), longer);
  for (const geometry of [portraits?.short, portraits?.long]) {
    if (geometry) owned.push(new THREE.Mesh(geometry,palette[0]));
  }
  parts[hairPart] = longer;
  const longHair = mergeGeometries(parts)!;
  longHair.userData.hair=body.geometry.userData.hair;
  function createBody(index: number, long: boolean, marcher: boolean, protesting: boolean) {
    const rig = clone(source);
    const human = rig.getObjectByName('Marcher') as THREE.SkinnedMesh;
    human.material = protesting ? protest[index] : palette[index];
    if (long) human.geometry = (marcher && portraits?.long) || longHair;
    else if (marcher && portraits?.short) human.geometry = portraits.short;
    rig.rotation.y = Math.PI;
    return rig;
  }
  return {body:createBody,helperPalette:palette[1]};
}

/** Quaternius Ultimate Modular Characters, CC0. See living/ATTRIBUTION.md.
 * Use the civilian idle, walking and running animations. */
export async function loadCrowd(signal: AbortSignal) {
  const flag = new Image();
  flag.src = '/assets/tirana-streets/revolucion/crest.svg';
  const [bytes] = await Promise.all([
    loadCityAssetBytes('/assets/tirana-streets/living/operator.glb', {signal}), flag.decode()
  ]);
  const {scene, animations} = await new GLTFLoader().parseAsync(bytes, '');
  const owned: THREE.Object3D[] = [scene];
  const actors = new Map<THREE.Group, THREE.AnimationMixer>();
  let detachGear:(()=>void)|undefined;
  function dispose() {
    detachGear?.();
    for (const [frame, mixer] of actors) {
      mixer.stopAllAction();
      mixer.uncacheRoot(mixer.getRoot());
      frame.removeFromParent();
    }
    actors.clear();
    releaseModels(owned);
    owned.length = 0;
  }
  try {
    signal.throwIfAborted();
    // The volunteer skin is optional for installations with older city packs.
    // Retain a working, scarfed helper on the regular rig if unavailable.
    const volunteer = await loadVolunteer(signal).catch(() => undefined);
    const outfitFor = crowdWardrobe(volunteer,owned);
    detachGear=outfitFor.detach;
    signal.throwIfAborted();
    const {body,helperPalette} = prepareBody(scene, owned, volunteer);
    // No need for per-finger mixer bindings on distant crowd members.
    const bodyClip = (clip: THREE.AnimationClip) => new THREE.AnimationClip(clip.name,clip.duration,
      clip.tracks.filter(t => !/^(Thumb|Index|Middle|Ring|Pinky)/.test(t.name)));
    const [idle, walk] = ['Idle','Walk'].map(name => {
      const clip = THREE.AnimationClip.findByName(animations, name);
      if (!clip) throw Error(`Missing crowd animation: ${name}`);
      return bodyClip(clip);
    });
    const running = THREE.AnimationClip.findByName(animations, 'Run');
    const run = running ? bodyClip(running) : undefined;
    const cloth = document.createElement('canvas');
    cloth.width = 560;
    cloth.height = 400;
    const textile = cloth.getContext('2d')!;
    textile.fillStyle = '#a20004';
    textile.fillRect(0,0,560,400);
    textile.drawImage(flag,85,5,390,390);
    const map = new THREE.CanvasTexture(cloth);
    map.colorSpace = THREE.SRGBColorSpace;
    const fabric = new THREE.MeshLambertMaterial({map});
    const signs = [
      placard('MIRATONI LIGJIN','#fff3db','#14783f',1.38,.43),
      placard('DORËHEQJE','#ce162b','#fff',1.38,.43)
    ];
    const badge = placard('TV','#085489','#fff',.24,.105);
    const camera = pressCamera();
    const inflatable = createCheerBat();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.019,.021,2,7),new THREE.MeshLambertMaterial({color:0xbd8953}));
    owned.push(...signs,badge,camera,pole,inflatable);

    function createPerson(role: Role, seed: number, protester = false) {
      const reporter = role === 'reporter', deputy = role === 'deputy';
      const long = reporter || seed % 3 === 1;
      const group = new THREE.Group(), frame = new THREE.Group();
      const protesting = protester && role === 'marcher';
      const rig = body(reporter ? 8 : seed % 8, long, role === 'marcher', protesting);
      if (deputy) {
        const suit = rig.getObjectByName('Marcher') as THREE.SkinnedMesh;
        suit.material = wardrobe(seed % 8, true);
      }
      const height = reporter ? .948 : .91 + (seed * 7 % 13) * .012;
      const width = long ? .929 : .97 + (seed * 11 % 7) * .029;
      frame.scale.set(width, height, width);
      frame.add(rig);
      group.add(frame);
      owned.push(frame);

      const bones = humanoidBones(rig);
      const outfit = role === 'marcher' ? outfitFor(group,frame,bones,protesting ? seed%8 : undefined) : undefined;
      const mixer = new THREE.AnimationMixer(rig);
      actors.set(frame, mixer);
      const locomotion = marcherClips(mixer,idle,walk,run);
      const arms = (['left','right'] as const).map(side => ({
        side, direction: side === 'left' ? -1 : 1,
        upper: bones.get(side+'arm')!, lower: bones.get(side+'forearm')!,
        a: new THREE.Quaternion(), b: new THREE.Quaternion(), posed: false
      }));
      const point = new THREE.Vector3();
      const wave = role === 'marcher' && seed % 6 === 0;
      const sign = role === 'marcher' && seed % 6 === 2 ? signs[Math.floor(seed/6) % 2].clone() : null;
      const mast = wave ? pole.clone() : null;
      let handle: THREE.Mesh | undefined;
      const banner = wave ? new THREE.Mesh(flagCloth(),fabric) : null;
      const wrist = bones.get('righthand')!;
      const rest = wrist.quaternion.clone();
      let prop: THREE.Group | undefined;
      // Fingers are absent from the mixer. Restore the open palm after a cheer.
      function grip(amount: number) {
        for (const finger of ['index','middle','ring','pinky']) {
          bones.get('righthand'+finger+'2')!.rotateX(-1.21 * amount);
          bones.get('righthand'+finger+'3')!.rotateX(-1.28 * amount);
          bones.get('righthand'+finger+'4')!.rotateX(-.8 * amount);
        }
        bones.get('righthandthumb2')!.rotateX(.41 * amount);
      }
      // Capture the open fingers before a possible permanent banner grip.
      const extra = createArcadePose(group,rig,'marcher');
      if (mast && banner) {
        grip(1);
        mast.add(banner);
        banner.position.set(.635,.55,0);
        frame.add(mast);
      }
      if (sign) frame.add(sign);
      if (reporter) {
        const cam = camera.clone(), press = badge.clone();
        cam.name = 'Reporter camera';
        cam.position.set(.216,1.54,-.305);
        press.position.set(0,-.079,-.105);
        press.rotation.y = Math.PI;
        press.scale.setScalar(.78);
        bones.get('chest')!.add(press);
        frame.add(cam);
      }

      let last = -1, lastId = -1, wasCaring = false, wasIdle = false, wasHidden = false;
      function animate(time: number, stride: number, rally: number, cheerAge = -1, risk = 0, hideProp = false, aid = 0, eyes = 0, hurt = 0,
                       cycle?: number, sprint = 0, person?: {id:number, phase:number, pole?:number}) {
        extra.restore();
        if (!group.visible) return;
        // Keep breathing, arm choice and gesture timing with this person
        // even when the same skeleton last carried another marcher's sign.
        const id = person?.id ?? seed;
        const offset = person?.phase ?? seed*2.41;
        const stopped = risk > .3;
        const caring = aid > 0 || eyes > 0 || hurt > 0;
        const assist = person?.pole ?? 0;
        if (assist && !handle) {
          handle = pole.clone();
          handle.name = 'Marcher · wooden handle';
          handle.scale.y=.73;
          frame.add(handle);
        }
        if (handle) handle.visible=!!assist;
        if (wasCaring !== caring) last=-1;
        wasCaring=caring;
        if (caring || assist) hideProp = true;
        if (sign) sign.visible = !stopped && !hideProp;
        if (mast) mast.visible = !stopped && !hideProp;
        const cheering = !caring && !stopped && role === 'marcher' && !mast && !sign && cheerAge >= 0 && cheerAge < cheerDuration;
        const wasCheering = !!prop?.visible;
        // Background spectators only need a low-frequency idle update.
        const resting = !assist && !cheering && !wasCheering && !stride && !caring && !stopped && rally < .15;
        if (resting && wasIdle && lastId===id && wasHidden===hideProp && time >= last && time - last < .1) return;
        lastId=id;
        wasHidden=hideProp;
        wasIdle=resting;
        last = time;
        if (cheering !== wasCheering) {
          if (!prop) {
            prop = inflatable.clone();
            frame.add(prop);
          }
          prop.visible = cheering;
          grip(cheering ? 1 : -1);
        }
        const raise = cheering ? THREE.MathUtils.smoothstep(cheerAge,0,.21)
          * (1 - THREE.MathUtils.smoothstep(cheerAge,cheerDuration-.27,cheerDuration)) : 0;
        const walkWeight = cycle===undefined ? THREE.MathUtils.smoothstep(stride,0,.65) : stride;
        if (mast || wasCheering) wrist.quaternion.copy(rest);
        for (const arm of arms) {
          if (!arm.posed) continue;
          arm.upper.quaternion.copy(arm.a);
          arm.lower.quaternion.copy(arm.b);
          arm.posed = false;
        }
        locomotion(time + offset,walkWeight,cycle,sprint);
        const cheer = Math.sin(time * (person ? 4.1+.52*Math.cos(offset) : 5) + offset);
        for (const arm of arms) {
          const {side,direction,upper,lower,a,b} = arm;
          let amount = 1;
          if (assist && direction>0) {
            const swing=THREE.MathUtils.smoothstep(assist,.33,1);
            point.set(.33-.18*swing,1.25+.2*Math.sin(assist*Math.PI),-.24-.33*swing);
          }
          else if (eyes && direction > 0) {
            amount = eyes;
            point.set(.07,1.59,-.287);
          }
          else if (aid) {
            amount = aid;
            point.set(direction*.17,1.24+direction*.15,-.51);
          }
          else if (hurt) {
            amount = hurt;
            point.set(direction*.11,1.14+direction*.08,-.28);
          }
          else if (stopped) {
            const handsUp = THREE.MathUtils.smoothstep(risk, .58, .88);
            amount = THREE.MathUtils.smoothstep(risk, .3, .45);
            point.set(direction * (.12 + handsUp * .26), 1.52 + handsUp * .27, -.24);
          }
          else if (reporter) point.set(direction > 0 ? .21 : .086, 1.43, direction > 0 ? -.31 : -.39);
          else if (deputy) {
            // An open-handed explanation, with a pause to listen between gestures.
            if (direction < 0) continue;
            const talk = .5 + .5 * Math.sin(time * 2.2 + offset);
            point.set(.2 + .07 * talk, 1.08 + .23 * talk, -.25 - .08 * talk);
          }
          else if (sign?.visible) point.set(.285 * direction,1.73 + .037*cheer,-.246);
          else if (mast?.visible && direction > 0) point.set(.35,1.375,-.34);
          else if (cheering && direction > 0) {
            amount = raise;
            point.set(.38 + .029 * (seed % 4), 1.635 + .125 * cheerPulse(cheerAge), -.215);
          }
          else {
            amount = THREE.MathUtils.smoothstep(rally,.18,.92);
            const waving = person ? mast?.visible : wave;
            if (!amount || (!waving && id % 4 === (direction > 0 ? 2 : 3))) continue;
            point.set(direction*(.29+.11*cheer+.042*(id%4)),1.73+.107*cheer,-.18-.03*(id%3));
          }
          arm.posed = true;
          a.copy(upper.quaternion);
          b.copy(lower.quaternion);
          solveHumanoidLimb(rig,bones,side,frame.localToWorld(point));
          upper.quaternion.slerp(a,1-amount);
          lower.quaternion.slerp(b,1-amount);
        }
        if (sign) {
          sign.position.set(0,2.025+.037*cheer,-.264);
          sign.rotation.z = .042*cheer;
        }
        if (prop?.visible) {
          rest.copy(wrist.quaternion);
          wrist.rotateY(.76 * raise);
          frame.worldToLocal(wrist.localToWorld(prop.position.set(0,.125,0)));
          prop.rotation.z = -.095 + .035 * Math.sin(cheerAge * Math.PI * 2 + offset);
          prop.scale.setScalar(raise);
        }
        if (handle?.visible) {
          const swing=THREE.MathUtils.smoothstep(assist,.33,1);
          handle.rotation.set(-.33-1.23*swing,.12*swing,-.19*(1-swing),'YXZ');
          handle.position.set(0,.47,0).applyQuaternion(handle.quaternion)
            .add(frame.worldToLocal(wrist.localToWorld(point.set(0,.132,0))));
        }
        if (mast?.visible && banner) {
          mast.rotation.z = .045*cheer;
          mast.rotation.y = .21*Math.sin(time*2+offset);
          rest.copy(wrist.quaternion);
          wrist.rotateY(.76);
          mast.position.set(0,.46,0).applyQuaternion(mast.quaternion)
            .add(frame.worldToLocal(wrist.localToWorld(point.set(0,.132,0))));
          const pos = banner.geometry.getAttribute('position');
          for (let i=0; i<pos.count; i++) {
            const u = pos.getX(i)/1.26 + .5;
            pos.setZ(i, .135*u*Math.sin(u*8.3-time*5+offset+pos.getY(i)));
          }
          pos.needsUpdate = true;
          banner.geometry.computeVertexNormals();
        }
      }
      animate(0,0,0);
      return {group, animate, arcade:extra.arcade, rescue:extra.rescue, seed, walkDuration: walk.duration, outfit, helperPalette};
    }
    return {createPerson,shareHeadgear:outfitFor.shareHeadgear,dispose};
  } catch (error) {
    dispose();
    throw error;
  }
}

// A pitched, swept blade with a wider root and contrasting tips. Both
// halves share one indexed buffer, instanced once per motor.
function rotor() {
  const blade=new THREE.BoxGeometry(.764,.018,.086,16);
  const p=blade.attributes.position;
  const color=new THREE.BufferAttribute(new Float32Array(p.count*3),3);
  const paint=new THREE.Color();
  for (let i=0;i<p.count;i++) {
    const x=p.getX(i), u=Math.abs(x)/.382, side=Math.sign(x);
    const chord=p.getZ(i)*(.56+.54*Math.sin(Math.PI*u));
    p.setXYZ(i,x,p.getY(i)+side*chord*(.34-.25*u),chord+side*.044*u*u);
    paint.setHex(u>.93 ? 0xffcb56 : u>.83 ? 0xdce3e7 : 0x455564);
    color.setXYZ(i,paint.r,paint.g,paint.b);
  }
  blade.setAttribute('color',color);
  blade.computeVertexNormals();
  return blade;
}

export function createDrone(media=false) {
  const {box, round, prop} = model();
  const white=0xe4e7e5, trim=media ? 0xffb23a : 0x276187, graphite=0x333d48, alloy=0x84939e;
  // Stepped, chamfered airframe, battery pack, heat sink and GNSS cover.
  round(ink,[0,-.05,0],[.59,.166,.57],1.13);
  round(graphite,[0,.041,0],[.68,.077,.637],.99);
  round(white,[0,.105,0],[.67,.073,.625],.86);
  round(trim,[0,.142,0],[.572,.024,.535],.93);
  round(white,[0,.164,-.026],[.288,.031,.253],.82);
  box(ink,[0,.003,.292],[.332,.178,.091]);
  box(alloy,[0,.042,.34],[.105,.022,.01]);
  for (let i=0;i<4;i++) box(0x5bffac,[(i-1.5)*.036,-.016,.34],[.023,.012,.011]);
  for (const x of [-1,1]) {
    for (let i=-2;i<=2;i++) box(ink,[x*.312,.062,i*.036],[.014,.045,.018]);
    // Carbon tubes terminate at the motor centres. Leave a clear channel
    // underneath the fuselage for the retractable payload cradle.
    box(ink,[0,0,0],[1.624,.071,.083],[0,x*.723,0]);
    box(graphite,[x*.264,.039-droneRestY,0],[.055,.078,.642]);
    for (const z of [-1,1]) {
      const mx=x*.598, mz=z*.527;
      box(ink,[x*.234,-.231,z*.184],[.04,.29,.053],[0,0,x*.207]);
      box(alloy,[x*.264,-.385,z*.184],[.066,.062,.074]);
      box(trim,[x*.264,-.387,z*.298],[.059,.071,.041]);
      box(trim,[mx*.69,.002,mz*.69],[.098,.087,.095],[0,-x*z*.723,0]);
      round(ink,[mx,.03,mz],[.195,.123,.195]);
      round(alloy,[mx,.09,mz],[.205,.024,.205]);
      round(graphite,[mx,.117,mz],[.185,.04,.185],.86);
      round(ink,[mx,.146,mz],[.104,.033,.104]);
      round(white,[mx,.184,mz],[.079,.043,.079],.65);
      round(z < 0 ? 0x54f7b4 : scarlet,[mx,-.042,mz],[.147,.026,.147],1.22);
    }
  }
  if (media) {
    // Mirrorless camera and gold wrap, baked into the body draw.
    box(ink,[0,-.25,-.065],[.36,.2,.21]);
    round(cream,[0,-.25,-.194],[.22,.084,.22],1,[Math.PI/2,0,0]);
    round(0x18465b,[0,-.25,-.244],[.17,.048,.17],1,[Math.PI/2,0,0]);
    box(scarlet,[.137,-.2,-.18],[.047,.039,.025]);
  } else {
    round(graphite,[0,-.159,0],[.315,.077,.315],1.09);
    round(alloy,[0,-.21,0],[.212,.046,.212]);
    round(ink,[0,-.238,0],[.16,.033,.16]);
    // Stabilised forward camera and recessed lens, clear of the drop bay.
    box(ink,[0,-.062,-.293],[.245,.174,.082]);
    round(alloy,[0,-.07,-.341],[.169,.042,.169],1,[Math.PI/2,0,0]);
    round(ink,[0,-.07,-.368],[.145,.027,.145],1,[Math.PI/2,0,0]);
    round(0x277392,[0,-.07,-.384],[.1,.012,.1],1,[Math.PI/2,0,0]);
    round(0xabe4f7,[.016,-.052,-.392],[.022,.006,.022],1,[Math.PI/2,0,0]);
  }
  const body=prop();
  const blades=new THREE.InstancedMesh(rotor(),
    new THREE.MeshLambertMaterial({vertexColors:true}),media ? 4 : 8);
  blades.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  body.add(blades);
  const matrix=new THREE.Matrix4();
  // A landed prop uses the same draw as the flying one. The hub and clipped
  // tip separate only on the first bounce, never on the press model.
  const tumble=new THREE.Matrix4(), size=new THREE.Vector3();
  let previous=NaN, previousBreak=-1;
  function spin(angle:number, broken=-1) {
    if (broken>=0 && !media) {
      if (broken===previousBreak) return;
      previousBreak=broken;
      previous=NaN;
      blades.count=8;
      const easing=1-(1-broken)**3;
      for (let i=0;i<4;i++) {
        const x=i&1 ? 1 : -1, z=i&2 ? 1 : -1;
        const phase=x*z*(.77+angle);
        // Short, bent remnant at the original pivot.
        blades.setMatrixAt(i,matrix.makeRotationY(phase)
          .multiply(tumble.makeRotationZ(x*easing*.64))
          .scale(size.set(.44,1,1)).setPosition(x*.598,.172,z*.527));
        const floor=-droneRestY+.018;
        const progress=Math.min(1,broken*(1+.08*i));
        const lift=progress<1 ? .46*progress*(1-progress) : 0;
        const y=.172+(floor-.172)*progress*progress+lift;
        blades.setMatrixAt(i+4,matrix.makeRotationY(phase+z*easing*3.5)
          .multiply(tumble.makeRotationX(x*progress*Math.PI*2))
          .scale(size.set(.37,1,.94))
          .setPosition(x*(.598+(.08+.06*i)*easing),y,z*(.527+(.36-.04*i)*easing)));
      }
      blades.instanceMatrix.needsUpdate=true;
      return;
    }
    previousBreak=-1;
    blades.count=4;
    if (angle===previous) return;
    previous=angle;
    for (let i=0; i<4; i++) {
      const x=i&1 ? 1 : -1, z=i&2 ? 1 : -1;
      blades.setMatrixAt(i,matrix.makeRotationY(x*z*(.77+angle)).setPosition(x*.598,.172,z*.527));
    }
    blades.instanceMatrix.needsUpdate=true;
  }
  spin(0);
  return Object.assign(body,{spin});
}

// Derive motion from the sampled simulation pose. A paused frame, low
// render rate or a district reload never advances the landing animation.
export function poseDrone(body:ReturnType<typeof createDrone>, air:ReturnType<typeof createDroneState>,
    time:number, calm:boolean) {
  body.visible &&= air.active || air.flight!=='hover';
  if (!body.visible) return;
  body.position.set(air.x,air.y,air.z);
  if (air.flight==='hover') {
    // Project a gentle world-space bank into the turning airframe.
    const bank=calm ? 0 : .065*Math.sin(time*.47);
    body.rotation.set(bank*Math.sin(air.yaw),air.yaw,bank*Math.cos(air.yaw),'YXZ');
    body.spin(calm || air.painted ? 0 : air.yaw*36);
    return;
  }
  const t=air.flight==='falling' ? THREE.MathUtils.clamp(
    (air.dropHeight-air.y)/Math.max(.001,air.dropHeight-droneRestY),0,1) : 1;
  const tilt=calm ? 0 : Math.sin(t*Math.PI);
  body.rotation.set(.37*tilt,air.yaw+(calm ? 0 : 1.9*t),-.76*tilt,'YXZ');
  const broken = air.flight==='falling' ? -1 : calm || air.flight==='grounded'
    ? 1 : THREE.MathUtils.clamp((time-air.landedAt)/.24,0,1);
  body.spin(calm ? 0 : air.yaw*36 + 3.4*(1-Math.exp(-air.dropAge*6)),broken);
}
