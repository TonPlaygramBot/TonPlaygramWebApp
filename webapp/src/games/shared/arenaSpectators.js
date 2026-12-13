// All the stands share one draw. The seated pose is in metres relative to
// the cushion, with the spectator looking along +Z. The public Domino game
// supplies its own THREE so keep the geometry and shader in that namespace.
function fanGeometry(T) {
  const vertices = [], faces = [], parts = [];
  const shirt = 0, trim = 1, skin = 2, hair = 3, trousers = 4, trainers = 5;
  const face = 6, mouth = 7, fringe = 8, sleeve = 9, crest = 10;
  const legs = 0, trunk = 1, head = 2;
  function vertex(bone, dye, x, y, z) {
    parts.push(bone, dye);
    vertices.push(x, y, z);
    return vertices.length / 3 - 1;
  }
  // Stack elliptical sections. Centre and taper vary independently to
  // shape the jaw, cheekbones, waist, shoulders, knees and cuffs.
  function sections(bone, count, rows) {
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
  }

  sections(trunk, 8, [
    [.031,.153,.108,.002,trousers],
    [.121,.164,.115,.005,trousers],
    [.133,.164,.118,.005,shirt],
    [.308,.145,.107,.001,shirt],
    [.463,.187,.133,.012,shirt],
    [.544,.192,.093,-.007,shirt],
    [.598,.081,.075,.008,shirt],
    [.603,.061,.064,.008,skin],
    [.691,.055,.055,.021,skin]
  ]);
  sections(head, 8, [
    [.627,.041,.052,.049,skin],
    [.669,.081,.096,.035,skin],
    [.738,.095,.105,.025,skin],
    [.777,.095,.113,.014,skin,0,.035],
    [.79,.102,.117,.015,fringe,0,.031],
    [.866,.095,.111,.009,hair],
    [.907,.064,.076,.015,hair],
    [.923,.001,.001,.013,hair]
  ]);
  function patch(bone, dye, a,b,c,d) {
    const i = vertex(bone,dye,...a);
    for (const p of [b,c,d]) vertex(bone,dye,...p);
    faces.push(i,i+1,i+2,i,i+2,i+3);
  }
  // Expression and stitched enamel badge. These are geometry rather than
  // camera-facing sprites, so the face also reads from the sidelines.

  patch(trunk,crest,[.047,.468,.137],[.082,.473,.123],[.082,.506,.108],[.047,.506,.123]);
  for (const s of [-1,1]) {
    const x = .108 * s, knee = .132 * s;
    sections(legs, 5, [
      [-.437,.07,.15,.418,trainers,knee],
      [-.377,.064,.142,.42,trainers,knee],
      [-.349,.056,.062,.37,trousers,knee],
      [-.017,.085,.086,.395,trousers,knee],
      [.065,.094,.23,.238,trousers,x,.01],
      [.134,.083,.241,.193,trousers,x],
      [.151,.025,.186,.154,trousers,x]
    ]);
    patch(head,mouth,[0,.68,.133],[s*.027,.691,.122],[s*.025,.696,.123],[0,.69,.134]);
    patch(head,face,[s*.023,.744,.123],[s*.047,.746,.113],[s*.044,.756,.115],[s*.023,.757,.123]);
    patch(head,hair,[s*.017,.77,.125],[s*.052,.769,.109],[s*.046,.777,.113],[s*.021,.779,.124]);
    patch(head,skin,[s*.085,.709,.039],[s*.11,.717,.02],[s*.11,.748,.021],[s*.081,.753,.017]);
    const a=vertex(head,skin,0,.76,.128);
    vertex(head,skin,s*.018,.713,.126);
    vertex(head,skin,0,.713,.149);
    faces.push(a,a+1,a+2);
    // The upper arm and forearm pivot independently. Local negative Y
    // follows each bone, shared by the relaxed, applause and wave poses.
    const upper = s < 0 ? 3 : 5;
    sections(upper,5,[
      [-.31,.005,.005,0,sleeve],
      [-.255,.048,.053,0,sleeve],
      [-.156,.058,.061,0,sleeve],
      [-.148,.062,.064,0,trim],
      [-.133,.062,.064,0,shirt],
      [.016,.066,.078,0,shirt],
      [.068,.001,.001,0,shirt]
    ]);
    sections(upper+1,5,[
      [-.354,.001,.001,0,skin],
      [-.312,.039,.051,0,skin],
      [-.241,.029,.034,0,skin],
      [-.213,.036,.041,0,sleeve],
      [-.058,.051,.052,0,sleeve],
      [.008,.044,.047,0,sleeve]
    ]);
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
  varying vec3 shaded;
  vec2 rotatePair(vec2 p, vec2 cs) {
    return vec2(dot(p,cs), dot(p,vec2(-cs.y,cs.x)));
  }
  void main() {
    // Hide an entire section in concert with its seat meshes.
    vec2 standNormal = vec2(kit.a,haircut.a);
    if (dot(arenaEye.xz,standNormal) >= 4.8 * scaleUnit) {
      gl_Position = vec4(2.,2.,2.,1.);
      return;
    }
    float bone = part.x, dye = part.y;
    vec3 transformed = position;
    vec3 n = normal;
    vec3 skin = complexion.rgb;
    vec3 dark = haircut.rgb;
    vec3 colour = kit.rgb;
    if (dye == 1.) colour = mix(kit.rgb,detail.rgb,.65);
    if (dye == 2.) colour = skin;
    if (dye == 3.) colour = dark;
    if (dye == 4.) colour = mix(vec3(.019,.025,.034),vec3(.052,.107,.162),complexion.a);
    if (dye == 5.) colour = mix(vec3(.055,.064,.08),vec3(.65,.68,.69),step(.45,detail.a));
    if (dye == 6.) colour = vec3(.012,.01,.015);
    if (dye == 7.) colour = skin * vec3(.53,.24,.24);
    if (dye == 8.) colour = complexion.a > .85 ? kit.rgb : dark;
    if (dye == 9.) colour = detail.a > .56 ? kit.rgb : skin;
    if (dye == 10.) colour = detail.rgb;
    if (bone == 1. && position.y > .45 && position.y < .55 && dye == 0.) {
      colour = mix(kit.rgb,detail.rgb,.55 * step(.68,complexion.a));
    }
    if (bone == 2.) {
      if (position.z < .01 && position.y > .659) colour = dark;
      if (dye == 8. || (dye==3. && position.y > .815)) {
        float bob = smoothstep(.64,.75,detail.a);
        if (dye == 8.) {
          float side = 1. - smoothstep(.017,.11,position.z);
          transformed.y -= (.036 + .147*bob)*side;
          transformed.x *= 1. + bob*side*.19;
          transformed.y += position.x * .14 * (complexion.a -.5);
        } else {
          transformed.y += .033*(detail.a-.47);
          transformed.x += (complexion.a-.5)*.042;
        }
        if (complexion.a > .85) {
          colour = kit.rgb;
          if (dye == 8.) transformed.z += max(0.,position.z)*.5;
        }
      }
      transformed.yz -= vec2(.65,.027);
      transformed.xz = rotatePair(transformed.xz,gesture.zw);
      n.xz = rotatePair(n.xz,gesture.zw);
      transformed.yz += vec2(.65,.027);
    } else if (bone > 2.) {
      float side = bone < 5. ? -1. : 1.;
      vec4 angles = side < 0. ? armL : armR;
      if (bone == 4. || bone == 6.) {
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
      transformed += vec3(.177*side,.525,0.);
    }
    if (bone > 0.) {
      transformed.y -= .12;
      transformed.yz = rotatePair(transformed.yz,gesture.xy);
      n.yz = rotatePair(n.yz,gesture.xy);
      transformed.y += .12;
    }
    // A broad front key and cool upper rim stay readable in games with
    // different exposure settings. Darken where the body meets the seat.
    float key = max(0.,dot(n,vec3(-.43,.68,.59)));
    float rim = max(0.,dot(n,vec3(.56,.61,-.56)));
    float ao = .53 + .47 * smoothstep(.0,.46,transformed.y);
    shaded = ao * (colour * (vec3(.31,.36,.44) + .74 * key)
                   + (.035 + .21 * colour) * vec3(.19,.73,1.) * rim);
    #include <project_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 shaded;
  void main() {
    gl_FragColor = vec4(shaded,1.);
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
  const material = new THREE.ShaderMaterial({
    uniforms: {arenaEye:{value:eye}, scaleUnit:{value:unit}},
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
  const motion = new THREE.InstancedInterleavedBuffer(new Float32Array(seats.length*16),16);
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
    return {phase:next()*6.283, pace:.75+.63*next(), lean:.065+.16*next(),
      style:Math.floor(next()*5), delay:next()*.33, direction:next()<.5 ? 1 : -1};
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
      const at=i*16, cycle=phase+time*pace;
      const pulse=reduced ? 0 : Math.max(0, Math.min(1,(cheer-delay)/(1-delay)));
      const response=pulse*pulse*(3-2*pulse);
      const applause=.5+.5*Math.sin(cycle*11);
      const idle=style===1 && !reduced ? Math.max(0,Math.min(1,4*Math.sin(cycle*.53)-2.7)) : 0;
      const clap=style<=1 ? Math.max(response,idle) : 0;
      angle(at, -lean-.025*Math.sin(cycle*2)+response*.115);
      angle(at+2,.34*Math.sin(.66*cycle)+.044*Math.sin(2.3*cycle));
      for(let j=0;j<2;j++) {
        const side=j ? 1 : -1;
        const wave=style>=2 && (style===2 || side===direction) ? response : 0;
        const pose=1-wave-clap;
        const rest=.05*Math.sin(cycle*1.25+side*phase);
        angle(at+4+j*4,pose*(.31+lean+rest)+clap*.85+wave*(2.28+.2*Math.sin(cycle*5)));
        angle(at+6+j*4,pose*(1.22+rest+.065*style)+clap*1.94+wave*(3.05+.17*Math.sin(cycle*6)));
        angle(at+12+j*2,side*(.15*pose+clap*(.19+.32*applause)-.17*wave));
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
  }
  return {group, update, dispose, eye};
}
