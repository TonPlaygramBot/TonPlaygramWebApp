import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { begin } from './campaign.mjs';

// One original, rigid bin in the local street frame. Bake the details into
// vertex colours so the ribs, castors, hinges and labels share one draw.
function streetBin() {
  const pieces:T.BufferGeometry[] = [];
  const tint = new T.Color();
  const shell = 0x267d72, lip = 0x379484, shade = 0x135449, lid = 0x243c42;
  const dark = 0x171d25, zinc = 0x9ba6ad, white = 0xe5f0df, red = 0xe53228;
  function add(part:T.BufferGeometry, color:number, x:number, y:number, z:number) {
    const geo = part.index ? part.toNonIndexed() : part;
    if (geo !== part) part.dispose();
    geo.deleteAttribute('uv');
    geo.translate(x,y,z);
    const p = geo.getAttribute('position');
    const colors = new Float32Array(p.count*3);
    tint.setHex(color);
    for (let i=0;i<p.count;i++) tint.toArray(colors,i*3);
    geo.setAttribute('color',new T.BufferAttribute(colors,3));
    pieces.push(geo);
  }
  function box(w:number,h:number,d:number,r=0) {
    return r ? new RoundedBoxGeometry(w,h,d,1,r) : new T.BoxGeometry(w,h,d);
  }
  function axle(radius:number,length:number) {
    return new T.CylinderGeometry(radius,radius,length,16).rotateZ(Math.PI/2);
  }
  const tub = box(1.32,.95,1,.09);
  const p = tub.attributes.position;
  for (let i=0;i<p.count;i++) {
    const taper = 1-.115*(.475-p.getY(i));
    p.setXYZ(i,p.getX(i)*taper,p.getY(i),p.getZ(i)*taper);
  }
  tub.computeVertexNormals();
  add(tub,shell,0,.69,0);
  add(box(1.34,.082,1.02,.027),shade,0,1.09,0);
  add(box(1.418,.062,1.085,.022),lip,0,1.157,0);
  add(box(1.326,.034,.996,.014),dark,0,1.19,0);
  for (const side of [-1,1]) {
    for (const end of [-1,1]) {
      const x = .493*side, z = .34*end;
      add(axle(.094,.075),dark,x,.094,z);
      add(axle(.052,.083),zinc,x,.094,z);
      add(axle(.023,.131),dark,x,.094,z);
      for (const face of [-1,1])
        add(box(.014,.13,.073).rotateX(end*.23),zinc,x+.047*face,.147,z+.015*end);
      add(box(.16,.036,.15,.01),zinc,x,.213,z+.03*end);
      // High-contrast retroreflective corner panels, repeated on the back.
      const badge = new T.Group();
      badge.position.set(.505*side,.832,.49*end);
      badge.rotation.set(end*.055,end===1 ? 0 : Math.PI,0,'YXZ');
      badge.updateMatrix();
      add(box(.137,.327,.012,.005).applyMatrix4(badge.matrix),white,0,0,0);
      for (let i=-1;i<=1;i++)
        add(box(.127,.049,.008).rotateZ(side*end*.42).translate(0,.092*i,.009)
          .applyMatrix4(badge.matrix),red,0,0,0);
    }
    for (const x of [-.36,-.27,.27,.36])
      add(box(.034,.68,.04,.014).rotateX(.055*side),lip,x,.668,.476*side);
    for (const z of [-.34,-.16,0,.16,.34])
      add(box(.052,.687,.039,.014).rotateZ(-.076*side),shade,.624*side,.656,z);
    // Side handles and the rear hinge pin.
    add(axle(.029,.52).rotateY(Math.PI/2),shade,.695*side,1.035,0);
    for (const z of [-.243,.243])
      add(box(.088,.088,.055,.018),lip,.672*side,1.046,z);
    add(axle(.044,.49),dark,.365*side,1.218,-.494);
    add(axle(.034,.58),zinc,.365*side,1.218,-.494);
    // Two independent lid profiles, one slightly ajar.
    const tilt = side===1 ? -.139 : -.035;
    const lidY = 1.23-.494*Math.sin(tilt);
    add(box(.688,.07,1.024,.027).rotateX(tilt),lid,.349*side,lidY,0);
    for (let i=-1;i<=1;i++)
      add(box(.042,.029,.82,.012).rotateX(tilt),dark,.349*side+.175*i,lidY+.041,0);
    add(box(.23,.043,.08,.018).rotateX(tilt),shade,.349*side,lidY-.49*Math.sin(tilt),.516);
  }
  // Three chasing arrows on the front. No canvas or external texture.
  for (let i=0;i<3;i++) {
    const arrow = new T.Shape();
    arrow.moveTo(-.084,.057);
    arrow.lineTo(.044,.057); arrow.lineTo(.044,.029);
    arrow.lineTo(.109,.082); arrow.lineTo(.044,.135);
    arrow.lineTo(.044,.105); arrow.lineTo(-.084,.105); arrow.closePath();
    add(new T.ShapeGeometry(arrow).rotateZ(i*2*Math.PI/3).rotateX(.055),white,0,.783,.488);
  }
  const geometry = mergeGeometries(pieces)!;
  for (const part of pieces) part.dispose();
  const mesh = new T.Mesh(geometry,new T.MeshStandardMaterial({
    vertexColors:true,roughness:.68,metalness:.12
  }));
  mesh.name = 'Street bin';
  mesh.receiveShadow = mesh.castShadow = true;
  return mesh;
}

// The warning has a street footprint and an eye-facing symbol so it can be
// read both from the pavement and the overhead view. It is never a collider.
function warningGraphics() {
  const uniforms = {
    showBin:{value:false}, progress:{value:0}, pulse:{value:0}, heat:{value:0}
  };
  const ground = new T.Mesh(new T.PlaneGeometry(3.8,3.8),new T.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, toneMapped:false,
    vertexShader:`
      varying vec2 p;
      void main() {
        p = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      uniform bool showBin;
      uniform float pulse, heat;
      void main(){
        vec2 q = abs(p)-vec2(.66,.495);
        float d = length(max(q,0.)) + min(max(q.x,q.y),0.) - .065;
        float aa = max(.003,fwidth(d));
        float band = 1.-smoothstep(.043,.043+aa,abs(d-.11));
        float wash = exp(-2.3*dot(p,p));
        vec3 tint = vec3(1.,.31,.018);
        float a;
        if (showBin) {
          float shadow = 1.-smoothstep(-.13,.21,d);
          tint = mix(vec3(.015,.012,.011),tint,.69*heat*smoothstep(-.14,.22,d));
          a = max(.46*shadow, .69*heat*wash);
        } else {
          float stripe = step(.48,fract((p.x+p.y)*4.));
          tint = mix(tint,vec3(.054,.031,.014),stripe*band);
          a = max(.9*band, (.12+.14*pulse)*(1.-smoothstep(.09,.23,d)));
        }
        gl_FragColor = vec4(tint,a);
        #include <colorspace_fragment>
      }`
  }));
  ground.name='Bin footprint';
  ground.rotation.x=-Math.PI/2;
  ground.position.y=.048;
  const icon = new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, toneMapped:false,
    vertexShader:`
      varying vec2 p;
      void main(){
        p = position.xy;
        vec4 eye = modelViewMatrix[3];
        eye.xy += .53*p;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader:`
      varying vec2 p;
      uniform float pulse, progress;
      void main(){
        float d = max(-p.y-.45, dot(vec2(abs(p.x),p.y),vec2(.866,.5))-.37);
        float aa = max(.009,fwidth(d));
        float face = 1.-smoothstep(-.01,aa,d);
        float ink = max(1.-smoothstep(.068,.068+aa,length(p-vec2(0.,-.23))),
          1.-smoothstep(.048,.048+aa,length(vec2(p.x,p.y-clamp(p.y,-.038,.285)))));
        float border = smoothstep(-.08,-.06,d);
        float arc = 1.-smoothstep(.025,.025+aa,abs(length(p)-.858));
        float remaining = step(progress,.5+atan(p.x,-p.y)/6.283185);
        vec3 gold = vec3(1.,.45+.22*pulse,.026);
        vec3 color = mix(gold,vec3(.021,.014,.011),max(ink,border)*face);
        gl_FragColor = vec4(color,max(face,arc*(.23+.77*remaining)));
        #include <colorspace_fragment>
      }`
  }));
  icon.name='Bin warning';
  icon.position.y=1.38;
  return {ground,icon,uniforms};
}

// A fixed billboard batch, ordered from the distant smoke to the small
// glowing flecks. The street event clock is the only animation source.
function atmosphere() {
  let seed = 27;
  const random = () => (seed = (seed*16807)%2147483647)/2147483647;
  const grain = new T.DataTexture(Uint8Array.from({length:64*64},()=>255*random()),64,64,T.RedFormat);
  grain.wrapS = grain.wrapT = T.RepeatWrapping;
  grain.magFilter = T.LinearFilter;
  grain.minFilter = T.LinearMipmapLinearFilter;
  grain.generateMipmaps = grain.needsUpdate = true;
  const geometry = new T.InstancedBufferGeometry();
  geometry.setIndex([0,1,2,0,2,3]);
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0],3));
  const smoke = 9, glow = 1, flames = 6, embers = 24;
  const samples:number[] = [];
  for (const [layer,count] of [smoke,glow,flames,embers].entries())
    for (let i=0;i<count;i++) samples.push(layer,(i+.5)/count,random(),random());
  geometry.setAttribute('sampleData',new T.InstancedBufferAttribute(new Float32Array(samples),4));
  const uniforms = {time:{value:0},heat:{value:0},grain:{value:grain}};
  const material = new T.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, toneMapped:false,
    blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
    vertexShader:`
      uniform float time;
      attribute vec4 sampleData;
      varying vec2 p;
      varying vec4 state;
      void main(){
        p = position.xy;
        float layer = sampleData.x, phase = sampleData.y, seed = sampleData.z;
        float a = 6.283185*sampleData.w;
        float u = 0., intensity = 1.;
        vec3 center = vec3(.09,1.31,.06);
        vec2 span;
        if (layer < .5) {
          u = fract(phase + time*.31);
          center += vec3(.74*u*u + .22*sin(a+2.5*u),.21+2.8*u,.27*cos(a)-.21*u);
          span = vec2(.86,.72)*(.58+u);
          intensity = smoothstep(0.,.24,u)*(1.-smoothstep(.54,1.,u));
        } else if (layer < 1.5) {
          center.y += .23;
          span = vec2(1.17,.98);
        } else if (layer < 2.5) {
          float h = .48+.22*seed+.068*sin(a+time*5.);
          center += vec3((phase-.5)*1.14,h-.12,.31*cos(a));
          span = vec2(.235+seed*.12,h);
        } else {
          u = fract(phase+time*(.48+.27*seed));
          center += vec3(.51*sin(a+u)+.48*u*u,1.94*u,.43*cos(a+2.*u));
          span = vec2(.018,.036)*(.64+seed);
          intensity = smoothstep(.06,.32,u)*(1.-smoothstep(.57,1.,u));
        }
        state = vec4(layer,seed,u,intensity);
        vec4 eye = modelViewMatrix * vec4(center,1.);
        eye.xy += span*p;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader:`
      uniform float time, heat;
      uniform sampler2D grain;
      varying vec2 p;
      varying vec4 state;
      float noiseAt(vec2 q){
        return .56*texture2D(grain,q).r+.29*texture2D(grain,q*2.18).r+.15*texture2D(grain,q*4.62).r;
      }
      void main(){
        float layer=state.x, seed=state.y, u=state.z;
        float r = dot(p,p);
        float alpha = state.w*heat;
        vec3 color;
        float cover;
        if (layer < .5) {
          float n = noiseAt(p*.059+vec2(seed+.014*time,2.*seed-.024*time));
          float edge = 1.-smoothstep(.05,.94,r+.95*(.5-n));
          color = mix(vec3(.17,.048,.018),vec3(.067,.075,.095),smoothstep(.08,.32,u));
          color *= .55+.91*n+.22*p.y;
          alpha *= edge*.68;
          cover = 1.;
        } else if (layer < 1.5) {
          color = vec3(1.,.154,.006);
          alpha *= exp(-3.8*r)*.38;
          cover = 0.;
        } else if (layer < 2.5) {
          float h = .5+.5*p.y;
          vec2 q = p*vec2(.027,.068)+vec2(seed,-.16*time);
          float n = noiseAt(q);
          float curl = p.x-.26*h*sin(8.*h+3.*time+seed*7.)+.37*(n-.5);
          float contour = .91-.87*h-abs(curl)+.97*(n-.5);
          float core = smoothstep(.13,.66,contour);
          color = mix(vec3(1.,.072,.004),vec3(1.,.74,.094),core);
          color = mix(color,vec3(1.,.97,.58),smoothstep(.63,.85,contour));
          alpha *= smoothstep(-.12,.15,contour)*smoothstep(0.,.11,h)*(1.-smoothstep(.74,1.,h));
          cover = .87;
        } else {
          color = vec3(1.,.54,.066);
          alpha *= 1.-smoothstep(.05,.94,r);
          cover = .18;
        }
        gl_FragColor = vec4(color,cover*alpha);
        #include <colorspace_fragment>
        gl_FragColor.rgb *= alpha;
      }`
  });
  const mesh = new T.Mesh(geometry,material);
  mesh.name = 'Bin atmosphere';
  // Sprites rise above the source quad's bounds. Keep the whole plume in
  // the frustum test, including its lateral drift.
  geometry.boundingSphere = new T.Sphere(new T.Vector3(.4,2.65,0),3.1);
  return {mesh,uniforms,grain,still:smoke+glow+flames,full:samples.length/4};
}

function slot(group:T.Group) {
  const bin=streetBin(), marker=warningGraphics(), air=atmosphere();
  group.add(marker.ground,marker.icon,bin,air.mesh);
  return {host:group,bin,marker,air};
}

export function createStreetObstaclesView() {
  const group = new T.Group();
  group.name='Revolucion · street event';
  group.visible=false;
  // At most three lazily-created slots. Keep the first slot directly on
  // the existing root so the pavement offset applies to the whole row.
  const pool:ReturnType<typeof slot>[] = [];
  let disposed=false;
  return {
    group,
    update(s:ReturnType<typeof begin>, calm:boolean) {
      if (disposed) return;
      const items=s.duel.obstacles;
      if (!items.length) {
        group.visible=false;
        return;
      }
      group.position.x=items[0].x;
      group.position.z=items[0].z;
      for (let i=items.length;i<pool.length;i++) pool[i].host.visible=false;
      for (let i=0;i<Math.min(items.length,3);i++) {
        const item=items[i];
        if (!pool[i]) {
          const host=i ? new T.Group() : group;
          if (i) group.add(host);
          pool.push(slot(host));
        }
        const {host,bin,marker,air}=pool[i];
        host.visible=item.age>=0 && item.age<item.life && (item.active || item.age<item.warn);
        if (!host.visible) continue;
        if (i) host.position.set(item.x-group.position.x,0,item.z-group.position.z);
        const rolling=!calm && items.length>1 && !item.active;
        const travel=rolling ? 1-T.MathUtils.smoothstep(item.age,0,item.warn) : 0;
        bin.position.x=Math.sign(item.x)*travel*1.12;
        bin.rotation.y=travel*.15;
        const time = calm ? 1.72 : s.elapsed + item.id*.271;
        const heat = item.active ? T.MathUtils.smoothstep(item.age-item.warn,0,.34) *
          T.MathUtils.smoothstep(item.life-item.age,0,.76) : 0;
        // Career already renders the physical bin in its static fixture batch.
        bin.visible = !item.fixture && (item.active || rolling);
        marker.icon.visible = !item.active;
        marker.uniforms.showBin.value = item.active;
        marker.uniforms.progress.value = item.active ? 1 : item.age/Math.max(.001,item.warn);
        marker.uniforms.pulse.value = calm ? .5 : .5+.5*Math.sin(time*6);
        marker.uniforms.heat.value=heat;
        air.mesh.visible = heat>0;
        air.uniforms.time.value=time;
        air.uniforms.heat.value=heat*(calm ? .68 : 1);
        air.mesh.geometry.instanceCount=calm || i>0 ? air.still : air.full;
      }
    },
    dispose() {
      if (disposed) return;
      disposed=true;
      group.visible=false;
      group.removeFromParent();
      for (const {host,bin,marker,air} of pool) {
        for (const mesh of [bin,marker.ground,marker.icon,air.mesh]) {
          mesh.geometry.dispose();
          mesh.material.dispose();
        }
        air.grain.dispose();
        host.clear();
      }
      pool.length=0;
    }
  };
}
