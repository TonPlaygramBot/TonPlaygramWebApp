import { spectatorAtlas } from './spectatorAtlas.js';
import { createAudienceVisibility } from './arenaVisibility.js';

// All the stands share one draw. The seated pose is in metres relative to
// the cushion, with the spectator looking along +Z. The public Domino game
// supplies its own THREE so keep the geometry and shader in that namespace.
function fanGeometry(T) {
  const vertices = [], faces = [], parts = [];
  const shirt = 0, trim = 1, skin = 2, hair = 3, trousers = 4, trainers = 5;
  const sleeve = 6, ear = 7, hairline = 8, nose = 9, brim = 10;
  const legs = 0, trunk = 1, head = 2;
  function vertex(bone, dye, x, y, z) {
    parts.push(bone, dye);
    vertices.push(x, y, z);
    return vertices.length / 3 - 1;
  }
  // Stack elliptical sections. Centre and taper vary independently to
  // shape the jaw, cheekbones, waist, shoulders, knees and cuffs.
  function sections(bone, count, rows, closeEnd = false, angles = null) {
    let previous;
    for (const [y, rx, rz, z, dye, x = 0, slope = 0] of rows) {
      const current = vertices.length / 3;
      if (rx === 0) {
        vertex(bone,dye,x,y,z);
        for (let i=0; i<count; i++) faces.push(previous+i, previous+(i+1)%count, current);
        return;
      }
      for (let i = 0; i < count; i++) {
        const t = angles ? angles[i] : i * Math.PI * 2 / count;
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
    [.061,.155,.111,.008,trousers],
    [.133,.169,.127,.009,shirt],
    [.294,.146,.103,.001,shirt],
    [.443,.17,.122,.011,shirt],
    [.535,.176,.102,-.003,shirt],
    [.593,.066,.068,.009,shirt,0,-.019],
    [.603,.053,.056,.014,skin,0,-.02],
    [.653,.05,.053,.024,skin]
  ]);
  // Separate scalp and face sections let the silhouette extend below the
  // ears on a bob, and project a visor on caps without stretching the face.
  // Concentrate the profile around the zygoma, recessed eye sockets
  // and brow. A coarser rear skull under the hair pays for the extra
  // section without increasing the per-fan triangle budget.
  const faceAngles=[0,.374,.787,1.195,1.91,Math.PI,-1.91,-1.195,-.787,-.374];
  sections(head, 10, [
    [.614,.031,.043,.059,skin],
    [.660,.066,.084,.036,skin,0,.003],
    [.708,.081,.099,.023,skin,0,.002],
    [.740,.077,.095,.023,skin],
    [.766,.078,.099,.023,skin],
    [.816,.071,.093,.015,skin]
  ],false,faceAngles);
  // Spend the available silhouette samples at the temples and hairline
  // rather than the hidden nape. Both sides still meet behind the ears.
  sections(head, 9, [
    [.759,.084,.113,.015,hairline,0,.035],
    [.808,.091,.116,.014,hair],
    [.839,.063,.078,.011,hair,0,.006],
    [.861,0,0,.013,hair]
  ],false,[0,.485,1.03,1.59,2.51,-2.51,-1.59,-1.03,-.485]);
  // A curved cloth bill, separate from the crown. The same vertices
  // collapse inside the head for spectators without a cap.
  for(let i=-2; i<=2; i++) {
    const t=i/2, edge=t*t;
    const at=vertex(head,brim,t*.08,.792-edge*.017,.105-edge*.057);
    vertex(head,brim,t*.077,.781-edge*.018,.181-edge*.046);
    if (i>-2) faces.push(at-2,at-1,at,at,at-1,at+1);
  }

  // Small features attached to their respective bones. Preserve rounded
  // thumbs, ear lobes and a nose in profile as well as from the front.
  function ridge(bone, dye, a, b, c, d) {
    const i = vertex(bone,dye,...a);
    for (const p of [b,c,d]) vertex(bone,dye,...p);
    faces.push(i,i+1,i+2,i,i+2,i+3);
    if (dye!==nose) faces.push(i,i+3,i+1);
  }
  for (const s of [-1,1]) {
    const x = .093 * s, knee = .122 * s;
    sections(legs, 5, [
      [-.447,.059,.127,.332,trainers,knee+s*.019],
      [-.371,.056,.114,.323,trainers,knee+s*.013,-.026],
      [-.349,.049,.06,.279,trousers,knee],
      [.015,.079,.084,.383,trousers,knee],
      [.078,.094,.25,.19,trousers,x,.007],
      [.157,.068,.205,.189,trousers,x,-.005]
    ],true);
    ridge(head,ear,[s*.093,.722,.016],[s*.077,.744,.026],[s*.074,.694,.038],[s*.079,.697,0]);
    ridge(head,nose,[0,.703,.137],[0,.743,.12],[s*.013,.696,.118],[0,.692,.12]);

    // The upper arm and forearm pivot independently. Local negative Y
    // follows each bone, shared by the relaxed, applause and wave poses.
    const upper = s < 0 ? 3 : 5;
    sections(upper,5,[
      [-.304,.022,.027,0,sleeve],
      [-.252,.044,.05,0,sleeve],
      [-.157,.053,.056,0,sleeve],
      [-.151,.058,.063,0,trim],
      [-.004,.071,.076,0,shirt,-s*.009],
      [.047,.047,.054,0,shirt,-s*.033,-.006]
    ],true);
    const palm=vertices.length / 3;
    sections(upper+1,5,[
      [-.315,.022,.047,.001,skin],
      [-.247,.024,.03,0,skin],
      [-.237,.031,.034,0,sleeve],
      [-.091,.046,.05,0,sleeve],
      [.014,.043,.046,0,sleeve]
    ]);
    for (let i=1;i<4;i++) faces.push(palm,palm+i+1,palm+i);
    // Twenty triangles previously rounded the end of a mitten. Four
    // separate tapered fingers tuck into the palm on a staggered arc.
    for(let k=0;k<4;k++){
      const z=-.026+k*.018;
      const y=[-.381,-.388,-.377,-.361][k];
      const base=vertex(upper+1,skin,s*.012,-.304,z-.009);
      vertex(upper+1,skin,s*.012,-.304,z+.009);
      vertex(upper+1,skin,-s*.013,-.304,z);
      vertex(upper+1,skin,-s*.006,y,z-.007);
      vertex(upper+1,skin,-s*.006,y,z+.007);
      const triangles=[[0,1,3],[1,4,3],[2,3,4],[2,4,1],[0,3,2]];
      for(const [a,b,c] of triangles)faces.push(base+a,base+(s>0?b:c),base+(s>0?c:b));
    }
    ridge(upper+1,skin,[-s*.025,-.321,-.055],[0,-.302,-.032],[0,-.257,-.016],[-s*.026,-.287,-.021]);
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
  #ifdef TIER_LAMPS
  uniform vec3 celebration;
  #endif
  uniform float scaleUnit, roomUnit, eyeLimit, showTime, response;
  varying vec3 shaded, pattern;
  varying vec3 expression;
  varying vec4 outfit;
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
    if (dot(arenaEye.xz,standNormal) >= eyeLimit * roomUnit) {
      gl_Position = vec4(2.,2.,2.,1.);
      return;
    }
    pattern = vec3(0.);
    expression = vec3(0.);
    outfit = vec4(0.);
    float bone = part.x, dye = part.y;
    float build = fract(gesture.w)-.5;
    float style = floor(detail.a*4.);
    float hairstyle = floor(complexion.a*4.);
    float cut = fract(4.*complexion.a);
    float fabric = fract(detail.a*19.+gesture.w);
    bool scarf = fabric>.70 && hairstyle!=3. && (style==0. || style==3.);
    bool beanie = hairstyle==3. && cut>.54;
    vec3 transformed = position;
    vec3 n = normal;
    vec3 skin = complexion.rgb;
    vec3 dark = haircut.rgb;
    vec3 colour = kit.rgb;
    if (dye == 1.) colour = kit.rgb*.62;
    if (dye == 2.) colour = skin;
    if (dye == 3.) colour = dark;
    if (dye == 4.) colour = mix(vec3(.019,.025,.034),vec3(.052,.107,.162),complexion.a);
    if (dye == 5.) colour = mix(vec3(.055,.064,.08),vec3(.65,.68,.69),step(.45,detail.a));
    if (dye == 6.) colour = style == 0. || style == 2. ? skin : kit.rgb;
    if (dye == 7. || dye == 9.) colour = skin * vec3(.96,.89,.87);
    if (dye == 7.) {
      // Mirrored folds need mirrored outer normals to avoid bright
      // ear lobes along one side of every head.
      n = normalize(vec3(sign(position.x),.08,.25));
      colour *= .75;
    }
    if (dye == 9.) {
      n = normalize(vec3(position.x*54.,position.y < .697 ? -.31 : .08,1.));
      colour = skin * (position.y < .697 ? .71 : .97);
    }
    if (dye == 10. && scarf) {
      // Repurpose the unused visor strip as a folded scarf around the
      // shoulders. The ends are woven into the chest material below.
      bone=1.;
      float bottom=step(.13,position.z);
      float t=position.x/(.08-.003*bottom);
      transformed=vec3(t*(.102+.031*bottom),.564-.048*bottom+.012*t*t,.102+.024*bottom-.036*t*t);
      n=normalize(vec3(1.4*t,.48-.53*bottom,1.));
      colour=detail.rgb*mix(.77,.39,bottom);
      paint(10.,vec2(.5+.47*t,.33+.35*bottom-.12*t*t),.87);
    } else if (bone == 0.) {
      float stance = fract(4.*detail.a)-.5;
      transformed.x *= 1. + build*.21 + stance*.38*smoothstep(.19,.4,position.z);
      // Keep feet on the same riser even when body heights vary.
      transformed.y *= mix(1., scaleUnit/length(instanceMatrix[1].xyz),1.-smoothstep(-.35,.01,position.y));
      if (dye == 5.) colour *= position.y < -.4 ? .49 : 1.;
      if (dye == 4. && position.y < 0.) colour *= .69;
      // Reuse the outfit varying for lower body cloth coordinates.
      // Their domain is disjoint from tops and sleeve trim.
      outfit=vec4(abs(position.x),position.y,position.z,7.);
      // Heel planted on the tread. Some fans tap a toe during applause.
      if (dye == 5. && showTime > 0. && detail.a > .47) {
        float tap = max(0.,sin(showTime*9.+complexion.a*22.));
        transformed.y += .032*tap*response*smoothstep(.27,.44,position.z);
      }
    } else if (bone == 1.) {
      // Chest material coordinates also cover the hidden side of each
      // torso. Keep the original atlas and fade the detail past the ribs.
      outfit=vec4(detail.rgb,scarf ? 1. : (style==1. ? 2. : (style==2. && fabric>.60 ? 3. : 0.)));
      float waist = 1. - smoothstep(.3,.56,position.y);
      transformed.x *= 1. + (.083 + waist*.284)*build;
      transformed.z *= 1. + waist*build*.49;
      if (style == 3. && dye == 0.) transformed.xz *= 1.07;
      paint(8.+style,vec2(.5+position.x/.358,(.606-position.y)/.48),dye == 0. ? step(.04,position.z) : 0.);
      // The chin shades the collar. Follow the head turn so the shadow
      // rolls off one shoulder as a neighbour catches the viewer's eye.
      float neckShade = smoothstep(.414,.576,position.y)
        * (1.-smoothstep(.035,.19,abs(position.x-.053*gesture.y)));
      if (dye == 2.) colour = skin*vec3(.45,.36,.32);
      else colour *= 1.-neckShade*.46;
    } else if (bone == 2.) {
      if (dye == 10.) {
        colour = kit.rgb*.59;
        if (beanie) {
          // A raised knit cuff follows the forehead instead of projecting
          // forwards like the baseball cap.
          float edge=step(.13,position.z);
          float t=position.x/(.08-.003*edge);
          transformed=vec3(.083*t,.803-.032*edge-.012*t*t,.144-.075*t*t);
          n=normalize(vec3(t,.34-edge*.60,1.));
          colour=mix(kit.rgb,detail.rgb,.18)*(.93-.32*edge);
        } else if (hairstyle==2.) {
          transformed=vec3(0.,.81,.02);
        } else if (hairstyle!=3.) {
          // Use the same ten visor vertices as a swept front lock.
          // Parting, volume and length differ even for adjacent cuts.
          float edge=step(.13,position.z);
          float t=position.x/(.08-.003*edge);
          float bob=hairstyle==1. ? 1. : 0.;
          float flow=build<0. ? -1. : 1.;
          float x=t*.072+flow*(.006-.020*edge)*(1.-abs(t));
          float drop=.011*cut+.012*bob*abs(t);
          float y=.823-.029*t*t-edge*(.021+drop+.008*t*flow);
          float z=.111-.071*t*t+.022*edge+.005*cut;
          transformed=vec3(x,y,z);
          n=normalize(vec3(1.1*t,.48-.43*edge,1.));
          colour=dark*(1.04+.22*(1.-edge));
          paint(12.+bob,vec2(.5+.41*t,.23+.69*edge),1.);
        } else {
          paint(15.,vec2(.5+position.x/.165,.74+.2*step(.13,position.z)),.72);
        }
      } else if (dye == 3. || dye == 8.) {
        float side = 1. - smoothstep(.044,.117,position.z);
        float bob = hairstyle == 1. ? 1. : 0.;
        float cap = hairstyle == 3. ? 1. : 0.;
        colour = mix(dark,kit.rgb,cap);
        if (dye == 8.) {
          float parting = hairstyle == 0. ? .003-position.x*.13 : -.003;
          if (bob==1.) parting = .002 + (.39-cut)*position.x*.44;
          transformed.y -= (.042+(.057+.162*cut)*bob)*side + parting*(1.-cap)*(1.-side);
          transformed.z -= .022 * bob * side;
          transformed.x *= 1. + (.018+(.11+.16*cut)*bob)*side;
          transformed.y += position.x * (.073 + .4*bob) * build;
          colour *= .68;
        } else {
          float crest = smoothstep(.79,.86,position.y);
          transformed.y += (.022*build + .016*bob + .009*cap)*crest;
          transformed.x += (build*.027 + .018*bob)*crest;
          transformed.z += .014*crest;
          if (hairstyle == 2.) {
            transformed.y += (.021*cut-.02)*crest;
            transformed.z -= .005*(1.-side);
            transformed.x -= .025*crest*cut;
            colour=mix(colour,vec3(.32,.29,.27),.38*side*step(.76,fabric));
          }
          if (hairstyle == 0.) transformed.z += .006;
          if (beanie) {
            transformed.y+=.03*crest;
            transformed.z-=.033*crest*crest;
          }
        }
        paint(beanie ? 10. : (hairstyle == 2. ? 12. : 12.+hairstyle), vec2(.5+position.x/.186,(.868-position.y)/.108),1.);
      } else if (dye == 2.) {
        if (position.z < .012) colour = dark;
        paint(floor(gesture.w),vec2(.5+position.x/.166,(.802-position.y)/.181),smoothstep(.031,.066,position.z));
        // The lower jaw narrows on some faces while the temples stay
        // full. Feather the shadow at the fringe and under a cap.
        float chin=1.-smoothstep(.63,.708,position.y);
        transformed.x *= 1.+(build*.37-.066)*chin;
        float brow = smoothstep(.722,.788,position.y);
        colour*=1.-brow*(hairstyle==3. && !beanie ? .51 : .21+.14*cut);
        n = normalize(n+vec3(0.,-.145*chin,.12*chin));
        if (position.y < .635) colour *= .68;
        // Distinguish long, angular and high-cheeked faces. Keep the
        // bridge anchored while the chin lowers during a crowd response.
        float jaw=1.-smoothstep(.620,.699,position.y);
        float profile=fract(4.*detail.a)-.5;
        transformed.z += jaw*(.004+profile*.013);
        if (position.y>.698 && position.y<.72) transformed.z += .006*(1.-abs(position.x)*10.);
        expression.y=response*(.56+.44*sin(12.*showTime+gesture.w*8.))*smoothstep(.06,.43,cut);
        transformed.y -= jaw*.011*expression.y;
        // Each spectator blinks on a distinct cadence. Compress only the
        // eye detail in the atlas, leaving glasses, jaw and brows in place.
        if (showTime > 0.) {
          float blink = fract((showTime + gesture.w*3. + complexion.a*7.)/(3.3+detail.a*2.5));
          expression.x = 1.-smoothstep(.004,.025,abs(blink-.5));
          // Saccades settle as the crowd reacts. Eye motion is independent
          // of eyelid motion and stops with the reduced motion clock.
          expression.z = (.7*gesture.y+.27*sin(showTime*1.7+gesture.w*11.))*(1.-response);
        }
      }
      transformed.x *= .948+.101*fract(detail.a*4.);
      transformed.y = .65 + (transformed.y-.65)*(.926+.136*cut);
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
        float fingers = clamp((-position.y-.247)/.131,0.,1.);
        float watch = side > 0. && detail.a > .64 ? 1. : 0.;
        paint(14.,vec2(.5+position.z/.09,mix(.26+.74*fingers,fingers,watch)),dye == 2. ? 1. : 0.);
        vec2 tilt = side < 0. ? reach.xy : reach.zw;
        // Turn palms down on relaxed laps and inward on applause.
        if (dye == 2.) {
          // Opening a wave fans the fingertips and turns the palm
          // towards the court. Applause keeps both wrists facing in.
          float wave=1.-smoothstep(-.42,.22,angles.x);
          float tips=smoothstep(.317,.362,-position.y);
          transformed.z*=1.+tips*wave*.44;
          transformed.x-=side*tips*(1.-wave)*.009;
          float flex=side*wave*(angles.w-.18)*1.95;
          transformed.xy=rotatePair(transformed.xy+vec2(0.,.247),headRotation(flex))-vec2(0.,.247);
          n.xy=rotatePair(n.xy,headRotation(flex));
          float palm = side*(.98*smoothstep(-.28,.02,angles.z)-(.86+.16*angles.w)*wave);
          transformed.xz = rotatePair(transformed.xz,headRotation(palm));
          n.xz = rotatePair(n.xz,headRotation(palm));
        }
        transformed.xy = rotatePair(transformed.xy,tilt);
        n.xy = rotatePair(n.xy,tilt);
        transformed.yz = rotatePair(transformed.yz,angles.zw);
        transformed.yz += rotatePair(vec2(-.267,0.),angles.xy);
        n.yz = rotatePair(n.yz,angles.zw);
      } else {
        if (dye == 6. && position.y > -.2) colour *= .78;
        if (style == 0. && (dye == 1. || dye == 0.)) {
          colour=mix(kit.rgb,detail.rgb,.14)*(dye==1. ? .67 : 1.);
        }
        if (style == 1. && dye == 0.) colour*=.68;
        if (style == 2. && fabric>.60 && dye==1.) colour=detail.rgb*.65;
        if (style == 3. && dye == 1.) colour*=.55;
        if (style == 3.) transformed.xz *= 1.08;
        // Pack a sleeve style and shoulder-to-elbow distance into the
        // same varying as the chest. The piping moves with each arm.
        float trimStyle = style==1. ? 5. : (style==2. ? 6. : 4.);
        if (style!=3. || fabric>.42) {
          outfit=vec4(detail.rgb,trimStyle+.25-position.y);
        }
        transformed.yz = rotatePair(transformed.yz,angles.xy);
        n.yz = rotatePair(n.yz,angles.xy);
      }
      transformed += vec3((.17+.022*build)*side,.49,.008);
    }
    if (bone > 0.) {
      transformed.y -= .12;
      // Weight shifts about the pelvis as a spectator turns to a
      // neighbour. The seated lower body and the shoes remain fixed.
      vec2 turn=headRotation(.123*gesture.y);
      transformed.xz=rotatePair(transformed.xz,turn);
      n.xz=rotatePair(n.xz,turn);
      vec2 lean=headRotation(.084*gesture.y+.052*build);
      transformed.xy=rotatePair(transformed.xy,lean);
      n.xy=rotatePair(n.xy,lean);
      transformed.yz = rotatePair(transformed.yz,headRotation(gesture.x));
      n.yz = rotatePair(n.yz,headRotation(gesture.x));
      transformed.y += .12;
    }
    // A broad front key and cool upper rim stay readable in games with
    // different exposure settings. Darken where the body meets the seat.
    vec3 keyDirection=normalize(vec3(.51*standNormal.y-.23*standNormal.x,.74,.58));
    float key = max(0.,dot(n,keyDirection));
    float rim = max(0.,dot(n,vec3(-.59*standNormal.y,.58,-.58)));
    // Seat contact, the shadow between the legs and a slight bounce
    // from the front rail all use the animated local position.
    float ao = .35 + .65 * smoothstep(.06,.43,transformed.y);
    if(bone==0.) {
      ao+=.31*smoothstep(.14,.41,transformed.z);
      ao*=.72+.28*smoothstep(.015,.093,abs(transformed.x));
    }
    if (bone>2.) {
      float gap=abs(transformed.x)+.52*max(0.,transformed.z);
      ao*=.63+.37*smoothstep(.104,.242,gap);
    }
    float fill = .86 + .14 * n.y;
    float tier = smoothstep(6.,9.,length(instanceMatrix[3].xz)/roomUnit);
    float lamp = .93+.05*standNormal.x-.28*tier;
    shaded = ao * lamp * (colour * (vec3(.231,.276,.373)*fill + vec3(1.10,.96,.795) * key)
                          + (.048 + .26 * colour) * vec3(.38,.74,1.) * rim);
    // Local fill from the fascia gives faces modelling even on the
    // upper tiers. A narrow moving glint follows the viewer across hair,
    // broader sheen follows the weave of sports jackets.
    if (bone > 0.) {
      vec3 normalisedOffset=arenaEye-instanceMatrix[3].xyz;
      vec3 view=normalize(normalisedOffset*mat3(instanceMatrix)+vec3(.0001));
      vec3 halfVector=normalize(view+keyDirection);
      float spec=max(0.,dot(n,halfVector));
      spec*=spec; spec*=spec; spec*=spec;
      float silhouette=1.-clamp(dot(n,view),0.,1.);
      float gloss=(dye == 3. || dye == 8.) ? .061 : (style==1. ? .031 : .013);
      if(bone==2. && (dye==2. || dye==9.)){
        gloss=.024;
        shaded+=skin*vec3(.118,.08,.055)*max(0.,n.z-.34*n.y);
      }
      shaded+=lamp*ao*(gloss*spec*spec+silhouette*silhouette*rim*vec3(.033,.059,.085));
      shaded+=response*ao*colour*vec3(.17,.094,.03)*max(0.,n.z);
    }
    #ifdef TIER_LAMPS
    // Project the seat on the terrace tangent. The three lamp banks
    // sit at -15, 0 and +15 degrees. Use their sine to pick a pool,
    // so changing seat scale or culling order cannot change the tint.
    vec2 radial=normalize(instanceMatrix[3].xz);
    float lateral=dot(radial,vec2(-standNormal.y,standNormal.x));
    float centre=clamp(floor(lateral/.258819+.5),-1.,1.);
    float offset=(centre*.258819-lateral)*7.6;
    float pool=1./(1.+offset*offset);
    float sweep=dot(radial,celebration.xy);
    float gold=celebration.z*sweep*sweep;
    vec3 source=mix(vec3(1.,.60,.236),vec3(.16,.77,1.),abs(centre)*(1.-gold));
    // Hair and the raised outer sleeve pick up the most back light.
    // The same sweep that travels along the plinth warms the rim.
    vec3 back=normalize(vec3(offset,.93,-1.));
    float skim=max(0.,dot(n,back));
    float bounce=max(0.,n.y-.23*n.z);
    float spread=(.44+.56*pool)*(.49+.83*tier)*(.98+.69*gold);
    vec3 reflected=source*spread*(skim*skim+.19*bounce);
    shaded+=ao*reflected*(.145+.49*colour);
    if(bone>0.)outfit.rgb*=1.+.45*reflected;
    #endif
    if(bone>0.)outfit.rgb*=ao*lamp*(.34+.58*key);
    #include <project_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 shaded, pattern;
  varying vec3 expression;
  varying vec4 outfit;
  uniform sampler2D portraitMap;
  void main() {
    #ifdef FAN_ATLAS
    vec2 uv=pattern.xy;
    if (expression.z!=0.) {
      vec2 d=abs(fract(uv*4.)-vec2(.5,.357));
      float iris=(1.-smoothstep(.018,.044,d.y))*(1.-smoothstep(.036,.082,abs(d.x-.159)));
      uv.x-=.006*expression.z*iris;
    }
    vec3 dye = texture2D(portraitMap,uv).rgb;
    if (expression.x > .0) {
      vec2 d = abs(fract(pattern.xy*4.) - vec2(.5,.357));
      float lid = (1.-smoothstep(.026,.046,d.y))*(1.-smoothstep(.064,.099,abs(d.x-.159)));
      dye = mix(dye,vec3(.31+.4*smoothstep(.002,.012,d.y)),expression.x*lid);
    }
    if(expression.y>.001) {
      // Opening stays within the printed lip line. No extra texture
      // sample, animation clip, material or per-frame atlas generation.
      vec2 lip=(fract(pattern.xy*4.)-vec2(.5,.695))*vec2(8.5,1.);
      float open=expression.y*(1.-lip.x*lip.x);
      float mouth=smoothstep(-.007,.007,open*.047-abs(lip.y));
      vec3 inside=mix(vec3(.228,.094,.12),vec3(.59,.28,.32),smoothstep(.004,.035,lip.y));
      inside=mix(inside,vec3(.92,.888,.87),1.-smoothstep(-.023,-.011,lip.y));
      dye=mix(dye,inside,mouth*expression.y);
    }
    vec3 highlight = max(vec3(0.),dye - .83) * 1.71;
    vec3 albedo = mix(shaded,shaded * min(vec3(1.),dye*dye*1.502) + highlight,pattern.z);
    if (outfit.w>6.9) {
      // Follow the curved knee rather than striping the entire shin.
      // Keep the high-frequency seam and folds soft at game distance.
      float x=outfit.x-.113;
      float knee=outfit.y+.30*abs(x);
      float crease=1.-smoothstep(.001,.012,abs(knee+.025));
      float shade=1.-smoothstep(.005,.066,abs(knee-.017));
      float outer=1.-smoothstep(.001,.009,abs(x-.061));
      float denim=smoothstep(-.35,-.31,knee);
      albedo*=1.+denim*(.21*shade-.32*crease-.23*outer);
      float sole=1.-smoothstep(-.432,-.425,outfit.y);
      albedo=mix(albedo,vec3(.17,.195,.22),.69*sole);
    } else if (outfit.w>4.) {
      float y=fract(outfit.w)-.25;
      // Contrast bands around jersey cuffs, knit stripes on tees and
      // twin piping at the shoulders of track jackets.
      if (outfit.w<5.) {
        float cuff=1.-smoothstep(.007,.012,abs(y-.128));
        albedo=mix(albedo,outfit.rgb*.76,cuff);
      } else if (outfit.w<6.) {
        float piping=1.-smoothstep(.004,.009,abs(abs(y-.026)-.013));
        albedo=mix(albedo,outfit.rgb*.82,piping);
      } else {
        float stitch=1.-smoothstep(.011,.017,abs(y-.093));
        albedo*=1.-.54*stitch;
      }
    } else if (outfit.w>.5 && pattern.z>.0) {
      vec2 p = (fract(pattern.xy*4.)-.0625)/.875;
      float x=abs(p.x-.5);
      if (outfit.w<1.5) {
        // Two scarf tails have different drapes and contrasting hems.
        float y=p.y+.052*step(.5,p.x);
        float d=abs(x-(.178+.061*y));
        float shape=(1.-smoothstep(.052,.070,d))*(1.-smoothstep(.71,.75,y));
        float rim=1.-smoothstep(.007,.015,abs(abs(y-.617)-.037));
        vec3 cloth=mix(outfit.rgb*.81,shaded*.55,rim);
        cloth*=.72+.23*(1.-smoothstep(.023,.052,d));
        albedo=mix(albedo,cloth,shape*pattern.z);
      } else if (outfit.w<2.5) {
        // Follow the opening between the lapels with a contrasting tee.
        float opening=.188*max(0.,1.-p.y/.76);
        float shirt=1.-smoothstep(opening-.032,opening,x);
        float collar=smoothstep(.006,.021,abs(length(vec2(x,.84*p.y))-.146));
        float under=mix(.4,.76,collar)*(.66+.34*smoothstep(.054,.19,p.y));
        albedo=mix(albedo,outfit.rgb*under,shirt*pattern.z);
      } else {
        float stripe=1.-smoothstep(.03,.049,abs(p.y+.079*x-.45));
        albedo=mix(albedo,outfit.rgb*.85,stripe*pattern.z);
      }
    }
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

/** Centres are cushion tops. A wide court may use a larger room than chair scale. */
export function createArenaSpectators(THREE, seats, unit = 1, roomUnit = unit, celebration, eyeLimit = 4.8) {
  const group = new THREE.Group();
  group.name = 'TonPlayGram · spectators';
  const eye = new THREE.Vector3();
  const geometry = fanGeometry(THREE);
  const atlas = spectatorAtlas(THREE);
  const material = new THREE.ShaderMaterial({
    defines: {...(atlas && {FAN_ATLAS:1}), ...(celebration && {TIER_LAMPS:1})},
    uniforms: {
      ...(celebration && {celebration}),arenaEye:{value:eye}, eyeLimit:{value:eyeLimit},
      scaleUnit:{value:unit}, roomUnit:{value:roomUnit}, response:{value:0},
      portraitMap:{value:atlas}, showTime:{value:0}
    },
    vertexShader, fragmentShader, side:THREE.DoubleSide, toneMapped:false
  });
  const mesh = new THREE.InstancedMesh(geometry,material,seats.length);
  mesh.name = 'Audience · seated fans';
  mesh.frustumCulled = false;
  // The crowd cannot intercept board picks.
  mesh.raycast = () => {};
  group.add(mesh);

  // One interleaved upload for all visible limb rotations. The stable
  // roster remains in seat order, independent of the GPU draw slots.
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
    const height = .925 + .13*next();
    const width = .877 + .202*next();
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
    const portrait=Math.fround(bob && (face===2 || face===5) ? features+1 : features);
    // Aim at a point just above play. The top row and gallery seats look
    // down farther. Limit turns to a natural range for the side galleries.
    const distance = Math.max(unit,Math.hypot(x,z));
    const build=portrait%1-.5;
    const contact=Math.asin((.17+.022*build-.026)/.321);
    return {contact,portrait, phase:next()*6.283, pace:.75+.63*next(), lean:-.026+.296*next(),
      style:Math.floor(next()*7), delay:next()*.41, direction:next()<.5 ? 1 : -1,
      eyeY:y+.72*unit*height, rightX:Math.cos(yaw), forwardX:Math.sin(yaw),
      lookX:Math.max(-.53, Math.min(.53,(-x*Math.cos(yaw)+z*Math.sin(yaw))/distance)),
      lookY:Math.max(-.39, Math.min(.05,-(y-.11*unit)/distance))};
  });

  const data = motion.array;
  function angle(offset,radians) {
    data[offset] = Math.cos(radians);
    data[offset+1] = Math.sin(radians);
  }
  // A spectator resting their chin can turn to a neighbour. Find the
  // fingertip destination in chest space, before the common body lean.
  // Match the shader's pitch then yaw about the neck, then solve the
  // elbow-down two-link pose. Only solve the hand that is actually raised.
  const upper=.267, tip=Math.hypot(.388,.015), bias=Math.atan2(.015,.388);
  const elbowPose={lift:0,bend:0,tilt:0};
  function supportChin(at,side) {
    const yaw=data[at+1], pitch=data[at+2];
    const cy=Math.sqrt(1-yaw*yaw), cp=Math.sqrt(1-pitch*pitch);
    const dz=.047*pitch+.076*cp;
    const x=.019*cy+side*dz*yaw;
    const y=.654-.047*cp+.076*pitch-.49;
    const z=.027+dz*cy-side*.019*yaw-.008;
    const inset=.17+.022*(data[at+3]%1-.5)-x;
    const forearm=Math.sqrt(tip*tip-inset*inset);
    const reach=Math.sqrt(y*y+z*z);
    const length=Math.sqrt(forearm*forearm+.008*.008);
    const direction=Math.atan2(z,-y);
    const bend=Math.acos(Math.max(-1,Math.min(1,
      (reach*reach-upper*upper-length*length)/(2*upper*length)
    )));
    const lift=direction-Math.atan2(length*Math.sin(bend),upper+length*Math.cos(bend));
    elbowPose.lift=lift;
    elbowPose.bend=lift+bend+Math.atan2(.008,forearm);
    elbowPose.tilt=Math.asin(inset/tip)-bias;
  }
  // Three response speeds give nearby fans different reaction times. Only
  // these three points need easing. Every visible fan resolves its own gaze
  // from its original seat, even when frustum culling rearranges draw slots.
  const attention=[.09,.16,.24].map(lag=>({lag,point:new THREE.Vector3(),weight:0}));
  let sampledFrame;
  function follow(frame,watch,reduced) {
    if(reduced||!watch) {
      for(const track of attention)track.weight=0;
      sampledFrame=undefined;
      return;
    }
    if(frame===sampledFrame)return;
    const target=watch();
    const dt=Math.min(3,Math.max(1,frame-(sampledFrame??frame)))/24;
    sampledFrame=frame;
    for(const track of attention){
      const mix=1-Math.exp(-dt/track.lag);
      if(target) {
        if(track.weight===0)track.point.copy(target);
        else track.point.lerp(target,mix);
        track.weight+=(1-track.weight)*mix;
      }else{
        track.weight*=1-mix;
        if(track.weight<.002)track.weight=0;
      }
    }
  }
  let lastFrame, stopped = false, disposed = false, visibility;
  function update(seconds=0, cheer=0, reduced=false, camera, world, watch) {
    if (disposed) return;
    if(camera && world && !visibility)visibility=createAudienceVisibility(THREE,seats,unit,mesh,palette);
    const repack=visibility?.select(camera,world);
    const frame = reduced ? 0 : Math.floor(seconds*24);
    if (!repack && lastFrame===frame && reduced===stopped) return;
    stopped=reduced;
    lastFrame=frame;
    const time=frame/24;
    material.uniforms.showTime.value = time;
    material.uniforms.response.value = reduced ? 0 : cheer;
    if(!mesh.count)return;
    follow(frame,watch,reduced);
    for (let i=0; i<mesh.count; i++) {
      const index=visibility ? visibility.slots[i] : i;
      const {contact,portrait,phase,pace,lean,style,delay,direction,lookX,lookY,eyeY,rightX,forwardX}=roster[index];
      const at=i*stride, cycle=phase+time*pace;
      data[at+3]=portrait;
      const pulse=reduced ? 0 : Math.max(0, Math.min(1,(cheer-delay)/(1-delay)));
      const response=pulse*pulse*(3-2*pulse);
      // Palms move quickly together then separate more slowly. Adjust
      // convergence to shoulder breadth so the hands meet at the clap.
      const beat=(cycle*1.77)%1;
      const separation=beat<.68 ? beat/.68 : (1-beat)/.32;
      const applause=1-separation*separation*(3-2*separation);
      const idle=style===1 && !reduced ? Math.max(0,Math.min(1,4*Math.sin(cycle*.53)-2.7)) : 0;
      const clap=style<=1 || style===5 ? Math.max(response,idle) : 0;
      const pondering=(style===4 || style===5) && !reduced
        ? Math.max(0,Math.min(1,2.3*Math.sin(cycle*.65)-.82)) : 0;
      const attentive=pondering*pondering*(3-2*pondering)*(1.-response);
      // Most people watch the centre, with a brief look to a neighbour
      // between points. A response brings attention back to the table.
      const {point,weight}=attention[index%3];
      let yaw=lookX, pitch=lookY;
      if(weight>0) {
        const dx=point.x-seats[index].x, dz=point.z-seats[index].z;
        const turn=Math.atan2(dx*rightX-dz*forwardX,dx*forwardX+dz*rightX);
        const tilt=Math.atan2(point.y-eyeY,Math.max(unit,Math.hypot(dx,dz)));
        yaw+=weight*(Math.max(-.61,Math.min(.61,turn))-lookX);
        pitch+=weight*(Math.max(-.57,Math.min(.31,tilt))-lookY);
      }
      const glance = reduced ? 0 : Math.max(0,Math.min(1,6*Math.sin(cycle*.69+phase)-4.8))*(1.-response)*(1-.91*weight);
      const breath = .012*Math.sin(cycle*1.52);
      const posture = lean+breath+.093*attentive-(.123+.045*Math.sin(cycle*5))*response;
      data[at]=Math.sin(-posture);
      data[at+1]=Math.sin(yaw+(.077*Math.sin(.55*cycle)+.031*direction)*(1-.63*weight)+.48*glance*direction);
      data[at+2]=Math.sin(posture+pitch*(1.-glance)+.025*Math.sin(1.18*cycle)-.071*clap*applause+.073*response);
      if(attentive>0)supportChin(at,direction);
      for(let j=0;j<2;j++) {
        const side=j ? 1 : -1;
        const wave=style>=2 && style!==5 && (style===2 || side===direction)
          ? response*(.912+.088*Math.sin(cycle*2+side*.71)) : 0;
        const chin=side===direction ? attentive : 0;
        const fold=style===6 ? 1-response : 0;
        const pose=1-wave-clap-chin-fold;
        const rest=.023*Math.sin(cycle*1.25+side*phase);
        const over=side*direction;
        const sway=Math.sin(cycle*4.+over*phase);
        angle(at+4+j*4,pose*(.152+lean*.62+rest+.053*over)+fold*(.395+.07*over)+chin*elbowPose.lift+clap*.83+wave*(2.37+.25*sway));
        angle(at+6+j*4,pose*(1.39+lean+rest+.018*style)+fold*(2.55+.55*over)+chin*elbowPose.bend+clap*1.94+wave*(2.96+.165*sway));
        angle(at+12+j*2,side*((.118+.046*(style%5)+.035*over)*pose+1.24*fold+elbowPose.tilt*chin+clap*(.134+(contact-.134)*applause)-(.22+.117*sway)*wave));
      }
    }
    // Three r164+ supports partial interleaved uploads. A cropped view
    // updates only the visible prefix, with no readback or new buffers.
    motion.clearUpdateRanges();
    motion.addUpdateRange(0,mesh.count*stride);
    motion.needsUpdate=true;
  }
  update(0);
  function dispose() {
    if (disposed) return;
    disposed=true;
    visibility=null;
    group.removeFromParent();
    mesh.dispose();
    geometry.dispose();
    material.dispose();
    material.uniforms.portraitMap.value?.dispose();
    material.uniforms.portraitMap.value = null;
  }
  return {group, update, dispose, eye};
}
