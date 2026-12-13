import { spectatorAtlas } from './spectatorAtlas.js';

// All the stands share one draw. The seated pose is in metres relative to
// the cushion, with the spectator looking along +Z. The public Domino game
// supplies its own THREE so keep the geometry and shader in that namespace.
function fanGeometry(T) {
  const vertices = [], faces = [], parts = [];
  const shirt = 0, trim = 1, skin = 2, hair = 3, trousers = 4, trainers = 5;
  const sleeve = 6, ear = 7, hairline = 8, nose = 9;
  const legs = 0, trunk = 1, head = 2;
  function vertex(bone, dye, x, y, z) {
    parts.push(bone, dye);
    vertices.push(x, y, z);
    return vertices.length / 3 - 1;
  }
  // Stack elliptical sections. Centre and taper vary independently to
  // shape the jaw, cheekbones, waist, shoulders, knees and cuffs.
  function sections(bone, count, rows, closeEnd = false) {
    let previous;
    for (const [y, rx, rz, z, dye, x = 0, slope = 0] of rows) {
      const current = vertices.length / 3;
      for (let i = 0; i < count; i++) {
        const t = i * Math.PI * 2 / count;
        vertex(bone, dye, x + rx * Math.sin(t), y + slope * Math.cos(t), z + rz * Math.cos(t));
      }
      if (previous !== undefined) {
        for (let i = 0; i < count; i++) {
          const k = (i + 1) % count;
          faces.push(previous+i, previous+k, current+i, current+i, previous+k, current+k);
        }
      }
      previous = current;
    }
    if (closeEnd) {
      for (let i=1; i<count-1; i++) faces.push(previous,previous+i,previous+i+1);
    }
  }

  sections(trunk, 8, [
    [.029,.151,.103,.002,trousers],
    [.105,.164,.123,.008,trousers],
    [.125,.166,.127,.009,shirt],
    [.312,.148,.108,.001,shirt],
    [.453,.179,.128,.012,shirt],
    [.54,.178,.104,-.005,shirt],
    [.593,.066,.068,.009,shirt,0,-.019],
    [.603,.053,.056,.014,skin,0,-.02],
    [.653,.05,.053,.024,skin]
  ]);
  // Separate scalp and face sections let the silhouette extend below the
  // ears on a bob, and project a visor on caps without stretching the face.
  sections(head, 10, [
    [.618,.028,.042,.063,skin],
    [.652,.067,.088,.037,skin],
    [.72,.085,.101,.024,skin],
    [.778,.083,.1,.021,skin],
    [.804,.066,.093,.014,skin]
  ]);
  sections(head, 10, [
    [.774,.094,.116,.015,hairline,0,.021],
    [.817,.097,.116,.012,hair],
    [.856,.072,.083,.011,hair],
    [.879,.001,.001,.013,hair]
  ]);

  // Small features attached to their respective bones. Preserve rounded
  // thumbs, ear lobes and a nose in profile as well as from the front.
  function ridge(bone, dye, a, b, c, d) {
    const i = vertex(bone,dye,...a);
    for (const p of [b,c,d]) vertex(bone,dye,...p);
    faces.push(i,i+1,i+2,i,i+2,i+3,i,i+3,i+1);
  }
  for (const s of [-1,1]) {
    const x = .098 * s, knee = .13 * s;
    sections(legs, 5, [
      [-.43,.068,.151,.422,trainers,knee],
      [-.365,.063,.137,.416,trainers,knee],
      [-.339,.05,.067,.368,trousers,knee],
      [.026,.084,.091,.389,trousers,knee],
      [.106,.094,.25,.215,trousers,x],
      [.13,.052,.211,.187,trousers,x]
    ],true);
    ridge(head,ear,[s*.098,.716,.026],[s*.082,.738,.028],[s*.08,.705,.049],[s*.078,.697,.008]);
    ridge(head,nose,[0,.698,.138],[0,.74,.121],[s*.012,.692,.12],[0,.689,.126]);

    // The upper arm and forearm pivot independently. Local negative Y
    // follows each bone, shared by the relaxed, applause and wave poses.
    const upper = s < 0 ? 3 : 5;
    sections(upper,5,[
      [-.303,.012,.012,0,sleeve],
      [-.255,.046,.052,0,sleeve],
      [-.15,.057,.059,0,sleeve],
      [-.138,.066,.067,0,trim],
      [.01,.068,.074,0,shirt],
      [.054,.045,.052,0,shirt,-s*.026]
    ],true);
    sections(upper+1,5,[
      [-.377,.007,.01,.006,skin],
      [-.341,.028,.05,.006,skin],
      [-.295,.036,.047,.002,skin],
      [-.25,.026,.031,0,skin],
      [-.235,.036,.039,0,sleeve],
      [-.061,.048,.052,0,sleeve],
      [.012,.043,.046,0,sleeve]
    ]);
    ridge(upper+1,skin,[-s*.018,-.328,-.046],[0,-.299,-.038],[0,-.26,-.011],[-s*.033,-.29,-.011]);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute('part',new T.Float32BufferAttribute(parts,2));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  return geo;
}

const vertexShader = /* glsl */ `
  attribute vec2 part;
  attribute vec4 kit, complexion, haircut, detail;
  attribute vec4 gesture, armL, armR, reach;
  uniform vec3 arenaEye;
  uniform float scaleUnit;
  varying vec3 shaded, pattern;
  void paint(float tile, vec2 place, float weight) {
    vec2 cell = vec2(mod(tile,4.),floor(tile/4.));
    pattern = vec3((cell*128. + vec2(8.) + 112.*clamp(place,0.,1.))/512., weight);
  }
  vec2 rotatePair(vec2 p, vec2 cs) {
    return vec2(dot(p,cs), dot(p,vec2(-cs.y,cs.x)));
  }
  // Head pitch, yaw and forward lean stay within +/- pi/2. Packing only
  // their sines keeps one attribute slot clear on 16-slot mobile devices.
  vec2 headRotation(float sine) {
    return vec2(sqrt(max(0.,1.-sine*sine)),sine);
  }
  void main() {
    // Hide an entire section in concert with its seat meshes.
    vec2 standNormal = vec2(kit.a,haircut.a);
    if (dot(arenaEye.xz,standNormal) >= 4.8 * scaleUnit) {
      gl_Position = vec4(2.,2.,2.,1.);
      return;
    }
    pattern = vec3(0.);
    float bone = part.x, dye = part.y;
    float build = fract(gesture.w)-.5;
    float style = floor(detail.a*4.);
    float hairstyle = floor(complexion.a*4.);
    vec3 transformed = position;
    vec3 n = normal;
    vec3 skin = complexion.rgb;
    vec3 dark = haircut.rgb;
    vec3 colour = kit.rgb;
    if (dye == 1.) colour = style == 0. ? mix(kit.rgb,detail.rgb,.22) : kit.rgb*.84;
    if (dye == 2.) colour = skin;
    if (dye == 3.) colour = dark;
    if (dye == 4.) colour = mix(vec3(.019,.025,.034),vec3(.052,.107,.162),complexion.a);
    if (dye == 5.) colour = mix(vec3(.055,.064,.08),vec3(.65,.68,.69),step(.45,detail.a));
    if (dye == 6.) colour = style == 0. || style == 2. ? skin : kit.rgb;
    if (dye == 7. || dye == 9.) colour = skin * vec3(.96,.89,.87);
    if (dye == 9.) n = vec3(position.x*31.,.18,.82);
    if (bone == 0.) {
      transformed.x *= 1. + build*.21;
    } else if (bone == 1.) {
      float waist = 1. - smoothstep(.3,.56,position.y);
      transformed.x *= 1. + waist*build*.33;
      transformed.z *= 1. + waist*build*.49;
      paint(8.+style,vec2(.5+position.x/.358,(.606-position.y)/.48),dye == 0. ? step(.04,position.z) : 0.);
      if (dye == 2.) colour = skin*.69;
    } else if (bone == 2.) {
      if (dye == 3. || dye == 8.) {
        float side = 1. - smoothstep(.041,.109,position.z);
        float bob = hairstyle == 1. ? 1. : 0.;
        float cap = hairstyle == 3. ? 1. : 0.;
        colour = mix(dark,kit.rgb,cap);
        if (dye == 8.) {
          float parting = hairstyle == 0. ? .017-position.x*.16 : .007;
          transformed.y -= (.054+.113*bob)*side + parting*(1.-cap)*(1.-side);
          transformed.z -= .012 * bob * side;
          transformed.x *= 1. + (.1+.18*bob)*side;
          transformed.y += position.x * .17 * build;
          transformed.z += .058*cap*smoothstep(.055,.127,position.z);
        } else {
          transformed.y += .022*(detail.a-.5);
          transformed.x += build*.022;
          if (hairstyle == 2.) transformed.y -= .019;
        }
        paint(hairstyle == 2. ? 12. : 12.+hairstyle, vec2(.5+position.x/.176,(.879-position.y)/.102),1.);
      } else if (dye == 2.) {
        if (position.z < .012) colour = dark;
        paint(floor(gesture.w),vec2(.5+position.x/.166,(.802-position.y)/.181),smoothstep(.028,.067,position.z));
        transformed.x *= 1.+build*.24*(1.-smoothstep(.642,.727,position.y));
      }
      transformed.yz -= vec2(.654,.027);
      transformed.yz = rotatePair(transformed.yz,headRotation(gesture.z));
      n.yz = rotatePair(n.yz,headRotation(gesture.z));
      transformed.xz = rotatePair(transformed.xz,headRotation(gesture.y));
      n.xz = rotatePair(n.xz,headRotation(gesture.y));
      transformed.yz += vec2(.654,.027);
    } else if (bone > 2.) {
      float side = bone < 5. ? -1. : 1.;
      vec4 angles = side < 0. ? armL : armR;
      if (bone == 4. || bone == 6.) {
        paint(14.,vec2(.5+position.x/.074,(-position.y-.25)/.127),dye == 2. ? 1. : 0.);
        vec2 tilt = side < 0. ? reach.xy : reach.zw;
        transformed.xy = rotatePair(transformed.xy,tilt);
        n.xy = rotatePair(n.xy,tilt);
        transformed.yz = rotatePair(transformed.yz,angles.zw);
        transformed.yz += rotatePair(vec2(-.267,0.),angles.xy);
        n.yz = rotatePair(n.yz,angles.zw);
      } else {
        transformed.yz = rotatePair(transformed.yz,angles.xy);
        n.yz = rotatePair(n.yz,angles.xy);
      }
      transformed += vec3((.173+.019*build)*side,.49,.008);
    }
    if (bone > 0.) {
      transformed.y -= .12;
      transformed.yz = rotatePair(transformed.yz,headRotation(gesture.x));
      n.yz = rotatePair(n.yz,headRotation(gesture.x));
      transformed.y += .12;
    }
    // A broad front key and cool upper rim stay readable in games with
    // different exposure settings. Darken where the body meets the seat.
    float key = max(0.,dot(n,vec3(.42*standNormal.y,.71,.55)));
    float rim = max(0.,dot(n,vec3(-.59*standNormal.y,.58,-.58)));
    float ao = .52 + .48 * smoothstep(.04,.4,transformed.y);
    float fill = .83 + .17 * n.y;
    float tier = smoothstep(6.,9.,length(instanceMatrix[3].xz)/scaleUnit);
    float lamp = .95+.05*standNormal.x-.26*tier;
    shaded = ao * lamp * (colour * (vec3(.31,.35,.45)*fill + vec3(.87,.79,.7) * key)
                          + (.052 + .25 * colour) * vec3(.29,.71,1.) * rim);
    #include <project_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 shaded, pattern;
  uniform sampler2D portraitMap;
  void main() {
    #ifdef FAN_ATLAS
    vec3 dye = texture2D(portraitMap,pattern.xy).rgb;
    vec3 highlight = max(vec3(0.),dye - .83) * 2.55;
    vec3 albedo = mix(shaded,shaded * min(vec3(1.),dye*1.226) + highlight,pattern.z);
    gl_FragColor = vec4(albedo,1.);
    #else
    gl_FragColor = vec4(shaded,1.);
    #endif
    #include <colorspace_fragment>
  }
`;

const jerseys = [0x227b88,0x315390,0xe4ebeb,0x293348,0x116973,0xc9a86c,
  0x445165,0x783d59,0x305590,0xb64946,0x253856,0x233243,0x2a846d,0xd78b34];
const skins = [0xf2b388,0xe0a47b,0xbb7850,0x824b37,0xc18a67,0x935633,0xe8ac82,0xf2c19b];
const hair = [0x272329,0x3c2821,0x52382b,0x231c1a,0x9e6536,0x211d19,0x26252a,0x573026,0xc49f6c,0x888686];
const trims = [0xf3e8cf,0xd8ffff,0x5cdddc,0xfabe63,0xadc9f3];

/** Centres are the tops of seat cushions. All distances scale with unit. */
export function createArenaSpectators(THREE, seats, unit = 1) {
  const group = new THREE.Group();
  group.name = 'TonPlayGram · spectators';
  const eye = new THREE.Vector3();
  const geometry = fanGeometry(THREE);
  const atlas = spectatorAtlas(THREE);
  const material = new THREE.ShaderMaterial({
    defines: atlas ? { FAN_ATLAS:1 } : {},
    uniforms: {arenaEye:{value:eye}, scaleUnit:{value:unit}, portraitMap:{value:atlas}},
    vertexShader, fragmentShader, side:THREE.DoubleSide, toneMapped:false
  });
  const mesh = new THREE.InstancedMesh(geometry,material,seats.length);
  mesh.name = 'Audience · seated fans';
  mesh.frustumCulled = false;
  // The crowd cannot intercept board picks.
  mesh.raycast = () => {};
  group.add(mesh);

  // One interleaved upload for all the limb rotations. Roster, colours
  // and placements remain static for the life of the room.
  const stride = 16;
  const motion = new THREE.InstancedInterleavedBuffer(new Float32Array(seats.length*stride),stride);
  motion.setUsage(THREE.DynamicDrawUsage);
  for (const [index,key] of ['gesture','armL','armR','reach'].entries()) {
    geometry.setAttribute(key,new THREE.InterleavedBufferAttribute(motion,4,index*4));
  }
  const palette = ['kit','complexion','haircut','detail'].map(key=>{
    const attribute = new THREE.InstancedBufferAttribute(new Float32Array(seats.length*4),4);
    geometry.setAttribute(key,attribute);
    return attribute;
  });
  let seed = 1787;
  const next = () => (seed = Math.imul(seed,1664525)+1013904223 >>> 0)/4294967296;
  const matrix = new THREE.Matrix4(), scale = new THREE.Vector3(), colour = new THREE.Color();
  const roster = seats.map(({x,y,z,yaw,sectionAngle=-yaw},i)=>{
    const height = .92 + .14*next();
    const width = .87 + .22*next();
    matrix.makeRotationY(yaw).scale(scale.set(width*unit,height*unit,unit)).setPosition(x,y,z);
    mesh.setMatrixAt(i,matrix);
    function choose(index,swatches) {
      colour.setHex(swatches[Math.floor(next()*swatches.length)]);
      palette[index].setXYZW(i,colour.r,colour.g,colour.b,next());
    }
    choose(0,jerseys);
    choose(1,skins);
    choose(2,hair);
    choose(3,trims);
    // Pack the stand direction into unused colour channels to stay under
    // the mobile vertex attribute limit alongside the instance matrix.
    palette[0].setW(i,Math.sin(sectionAngle));
    palette[2].setW(i,-Math.cos(sectionAngle));
    const features = next()*8;
    // The first three gesture components hold angles. The final component
    // carries a portrait tile and a fractional build variation. Keep the
    // roster independent of the complexion and jersey colours.
    const bob = Math.floor(palette[1].getW(i)*4) === 1;
    const face = Math.floor(features);
    motion.array[i*stride+3]=bob && (face===2 || face===5) ? features+1 : features;
    return {phase:next()*6.283, pace:.75+.63*next(), lean:.035+.206*next(),
      style:Math.floor(next()*7), delay:next()*.33, direction:next()<.5 ? 1 : -1};
  });

  const data = motion.array;
  function angle(offset,radians) {
    data[offset] = Math.cos(radians);
    data[offset+1] = Math.sin(radians);
  }
  let lastFrame, stopped = false, disposed = false;
  function update(seconds=0, cheer=0, reduced=false) {
    if (disposed) return;
    const frame = reduced ? 0 : Math.floor(seconds*24);
    if (lastFrame===frame && reduced===stopped) return;
    stopped=reduced;
    lastFrame=frame;
    const time=frame/24;
    for (let i=0; i<roster.length; i++) {
      const {phase,pace,lean,style,delay,direction}=roster[i];
      const at=i*stride, cycle=phase+time*pace;
      const pulse=reduced ? 0 : Math.max(0, Math.min(1,(cheer-delay)/(1-delay)));
      const response=pulse*pulse*(3-2*pulse);
      const applause=.5+.5*Math.sin(cycle*11);
      const idle=style===1 && !reduced ? Math.max(0,Math.min(1,4*Math.sin(cycle*.53)-2.7)) : 0;
      const clap=style<=1 || style===5 ? Math.max(response,idle) : 0;
      const attentive=style>=4 && !reduced
        ? Math.max(0,Math.min(1,2.3*Math.sin(cycle*.65)-.82))*(1.-response) : 0;
      data[at]=Math.sin(-lean-.025*Math.sin(cycle*2)+response*.115);
      // Track play with small looks aside and a sharper nod during applause.
      data[at+1]=Math.sin(.26*Math.sin(.66*cycle)+.053*Math.sin(2.3*cycle)+.065*direction);
      data[at+2]=Math.sin(lean-.09+.051*Math.sin(1.18*cycle)-.092*clap*applause);
      for(let j=0;j<2;j++) {
        const side=j ? 1 : -1;
        const wave=style>=2 && style!==5 && (style===2 || side===direction) ? response : 0;
        const chin=side===direction ? attentive : 0;
        const pose=1-wave-clap-chin;
        const rest=.05*Math.sin(cycle*1.25+side*phase);
        angle(at+4+j*4,pose*(.21+lean*.46+rest)+chin*.71+clap*.83+wave*(2.4+.22*Math.sin(cycle*5)));
        angle(at+6+j*4,pose*(1.41+.78*lean+rest+.043*style)+chin*3.18+clap*1.94+wave*(3.05+.17*Math.sin(cycle*6)));
        angle(at+12+j*2,side*((.095+.097*(style%5))*pose+.37*chin+clap*(.165+.34*applause)-(.11+.11*Math.sin(cycle*5))*wave));
      }
    }
    motion.needsUpdate=true;
  }
  update(0);
  function dispose() {
    if (disposed) return;
    disposed=true;
    group.removeFromParent();
    mesh.dispose();
    geometry.dispose();
    material.dispose();
    material.uniforms.portraitMap.value?.dispose();
    material.uniforms.portraitMap.value = null;
  }
  return {group, update, dispose, eye};
}
