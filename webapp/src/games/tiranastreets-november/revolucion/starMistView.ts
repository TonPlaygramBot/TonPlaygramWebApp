import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { begin } from './campaign.mjs';
import { arrivalDuration, capsuleRadius, capsuleRestY, mistLifetime, mistRadius, sampleLight, signalDuration, ventSpread } from './mistLight.mjs';
import { starFade } from './starMist.mjs';

type March = ReturnType<typeof begin>;
const { sin, cos, PI } = Math;

// A weathered lenticular shell around an illuminated equator. The seam,
// turned edges and recessed upper dish all share one surface and one draw.
function capsuleGeometry() {
  const iron=0x394a55, bronze=0xc48148, silver=0xc2d2d7, steel=0x849a9f;
  const profile=[
    [0,-.218,iron], [.098,-.218,iron], [.122,-.211,bronze],
    [.186,-.19,steel], [.24,-.151,silver], [.276,-.115,steel],
    [.284,-.10,iron], [.301,-.094,iron], [.322,-.081,silver],
    [.325,-.064,bronze], [.319,-.050,iron], [.282,-.043,iron],
    [.282,.043,iron], [.319,.050,iron], [.325,.064,bronze],
    [.322,.081,silver], [.301,.094,iron], [.284,.10,iron],
    [.276,.115,silver], [.24,.151,steel], [.186,.19,silver],
    [.15,.196,steel], [.143,.181,iron], [.121,.176,bronze],
    [.104,.164,iron], [.095,.149,iron], [.079,.15,silver], [0,.16,steel]
  ];
  const geometry=new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),32);
  const colors=new Float32Array(geometry.attributes.position.count*3);
  const tint=new THREE.Color(), verdigris=new THREE.Color(0x267573);
  for (let i=0;i<colors.length/3;i++) {
    const row=i%profile.length, theta=2*PI*Math.floor(i/profile.length)/32;
    const patina=sin(7*theta+.2*row)*cos(3*theta+.63*row);
    tint.setHex(profile[row][2]).lerp(verdigris,.49*Math.max(0,patina))
      .multiplyScalar(.91+.09*cos(11*theta+row)).toArray(colors,i*3);
  }
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
  return geometry;
}

// Seedless brushed metal. Green doubles as the roughness channel. One
// small pair of maps supplies both colours of the floating collectibles.
function capsuleMaterials() {
  const n=128, finish=new Uint8Array(n*n*4).fill(255), band=finish.slice();
  for (let i=0;i<n*n;i++) {
    const u=(i%n+.5)/n, v=(Math.floor(i/n)+.5)/n, row=v*27;
    const grain=sin(27*PI*u+v*1810)*cos(71*PI*u+v*733);
    const scratch=cos(v*680+sin(2*PI*u)*15)>.94 && sin(14*PI*u+v*63)>.59;
    const wet=.78+.12*grain+.08*cos(PI*16*u+cos(57*v)*2);
    finish.fill(scratch ? 244 : Math.round(234*wet),4*i,4*i+3);
    const equator=Math.abs(row-11.5);
    const line=equator<.36 || (equator<.48 && (i%16)<3);
    const glow=line || row>25.5 ? 255 : equator<1.3 ? 44 : 4;
    band.fill(glow,4*i,4*i+3);
  }
  const map=texture(finish,n), emissiveMap=texture(band,n);
  map.wrapS=emissiveMap.wrapS=THREE.RepeatWrapping;
  const active=new THREE.MeshStandardMaterial({
    vertexColors:true, map, roughnessMap:map, roughness:.46, metalness:.52,
    emissiveMap, emissive:0x28fff1, emissiveIntensity:1.8
  });
  const bonus=active.clone();
  bonus.emissive.setHex(0xffa51d);
  return {active,bonus};
}

// Bake the cuff, padded fingers and reinforced seams into one draw.
function workGlove() {
  const parts: THREE.BufferGeometry[] = [];
  const ink = 0x282140, gold = 0xffb12d, orange = 0xeb6627;
  function piece(x: number, y: number, z: number, w: number, h: number, d: number, tint: number, roll = 0) {
    const g = new RoundedBoxGeometry(w, h, d, 1, Math.min(w,h,d) * .45);
    g.deleteAttribute('uv');
    g.rotateZ(roll).translate(x,y,z);
    const value = new THREE.Color(tint);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) value.toArray(colors,i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(g);
  }
  piece(0,-.09,0,.57,.54,.22,gold);
  piece(0,-.425,0,.52,.23,.22,ink);
  piece(0,-.43,0,.53,.062,.23,0x6ff8ed);
  piece(0,-.345,0,.54,.047,.225,orange);
  piece(0,-.075,.103,.455,.36,.07,ink);
  piece(-.32,-.06,0,.185,.445,.19,gold,.58);
  piece(-.418,.091,0,.186,.165,.195,ink,.58);
  for (const [i, h] of [.45,.51,.46,.36].entries()) {
    const x = (i-1.5)*.14, bend = (.9-i)*.067;
    piece(x,.072+h*.5,0,.134,h,.177,gold,bend);
    piece(x-sin(bend)*h*.44,.06+h,0,.134,.153,.18,ink,bend);
    piece(x,.214,.087,.105,.143,.027,orange,bend);
  }
  // Twin woven chevrons match the turquoise cuff.
  for (const y of [-.112,-.017]) for (const side of [-1,1]) {
    piece(side*.068,y,.145,.172,.041,.018,0x6ff8ed,-side*.53);
  }
  const geometry = mergeGeometries(parts)!;
  parts.forEach(p => p.dispose());
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .63, emissive: 0xff752c, emissiveIntensity: .13, side: THREE.DoubleSide
  }));
  mesh.name = 'Builder’s glove';
  return mesh;
}

function texture(data: Uint8Array,n:number) {
  const map=new THREE.DataTexture(data,n,n);
  map.magFilter=THREE.LinearFilter;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=map.needsUpdate=true;
  return map;
}

// A small, reproducible noise field for the two plumes. Warp fine cloud
// detail through the coarse layer so stacked sprites have no regular bands.
function cloudNoise() {
  const grid=new Float32Array(32*32);
  let seed=153;
  for (let i=0;i<grid.length;i++) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    grid[i]=seed/4294967296-.5;
  }
  const value=(x:number,y:number)=>grid[(x&31)+32*(y&31)];
  function noise(x:number,y:number) {
    const i=Math.floor(x), j=Math.floor(y);
    x-=i; y-=j;
    const a=x*x*(3-2*x), b=y*y*(3-2*y);
    return (value(i,j)*(1-a)+value(i+1,j)*a)*(1-b)
      + (value(i,j+1)*(1-a)+value(i+1,j+1)*a)*b;
  }
  return (x:number,y:number)=>{
    const a=noise(x*2.5,y*2.5), b=noise(x*4-3,y*4+7);
    x+=.18*b; y+=.24*a;
    const drift=.64+.58*a+.48*b+.35*noise(8*x,8*y)+.21*noise(16*x,16*y)+.11*noise(32*x,32*y);
    return Math.max(0,Math.min(1,drift));
  };
}

function softMap(kind:'mist'|'glow'|'drop') {
  const n=kind==='mist' ? 128 : kind==='glow' ? 64 : 32;
  const noise=kind==='mist' ? cloudNoise() : undefined;
  const rgba=new Uint8Array(n*n*4).fill(255);
  for (let i=0;i<n*n;i++) {
    const x=(i%n+.5)*2/n-1, y=(Math.floor(i/n)+.5)*2/n-1;
    const edge=Math.max(0,1-x*x-y*y);
    if (kind==='drop') {
      const catchLight=Math.max(0,1-4*((x+.29)**2+(y-.32)**2));
      rgba[4*i+3]=255*Math.min(1,edge*6)*Math.min(1,.29+.46*(1-edge)+catchLight**4);
    } else {
      rgba[4*i+3]=255*(noise ? edge*noise(x,y) : edge**3);
    }
  }
  return texture(rgba,n);
}

// Ribbon joins the same samples as the vapour trail, closing gaps on
// long flights. No frame history, render-time integrator or new buffers.
function lightRibbon(group:THREE.Group) {
  const geometry=new THREE.PlaneGeometry(1,1,1,16);
  const positions=geometry.getAttribute('position') as THREE.BufferAttribute;
  positions.setUsage(THREE.DynamicDrawUsage);
  const colors=new Float32Array(positions.count*4).fill(1);
  for (let i=0;i<positions.count;i++) colors[i*4+3]=1-Math.floor(i/2)/16;
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,4));
  const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
    vertexColors:true, transparent:true, opacity:.42, depthWrite:false,
    side:THREE.DoubleSide, toneMapped:false, forceSinglePass:true
  }));
  mesh.frustumCulled=false;
  mesh.name='Mist capsule · wake';
  group.add(mesh);
  const edge=new THREE.Vector3(), previous=new THREE.Vector3(), normal=new THREE.Vector3();
  let count=0;
  function reset(view:THREE.Euler, color:number) {
    count=0;
    previous.set(0,0,0);
    mesh.visible=false;
    mesh.material.color.setHex(color);
    normal.set(0,0,1).applyEuler(view);
  }
  function extend(next:THREE.Vector3) {
    edge.subVectors(next,previous).cross(normal).normalize().multiplyScalar(.042);
    if (!count) {
      positions.setXYZ(0,-edge.x,-edge.y,-edge.z);
      positions.setXYZ(1,edge.x,edge.y,edge.z);
    }
    count++;
    edge.multiplyScalar(1-count/16);
    positions.setXYZ(2*count,next.x-edge.x,next.y-edge.y,next.z-edge.z);
    positions.setXYZ(2*count+1,next.x+edge.x,next.y+edge.y,next.z+edge.z);
    previous.copy(next);
    mesh.visible=true;
  }
  function flush() {
    geometry.setDrawRange(0,count*6);
    if (count) positions.needsUpdate=true;
  }
  return {reset,extend,flush};
}

// Two small camera-facing batches for the animated event. Droplets
// scatter around the two plumes and recede as the fog clears.
function liveMist(group: THREE.Group, fog: THREE.Texture, core: THREE.Mesh) {
  // The outer caps borrow the same geometry and maps. Reuse one draw for
  // both, allocated only when a Career volley actually separates.
  let vents: THREE.InstancedMesh | undefined;
  group.name = 'Mist capsule';
  const ribbon=lightRibbon(group);
  const drops = new THREE.InstancedMesh(new THREE.PlaneGeometry(.79,.79),
    new THREE.MeshBasicMaterial({map:softMap('drop'),transparent:true,depthWrite:false,toneMapped:false}),24);
  drops.name = 'Mist capsule · droplets';
  // 16 broad billows + three shells × two outlets × three puffs.
  const curls = new THREE.InstancedMesh(new THREE.PlaneGeometry(),
    new THREE.MeshBasicMaterial({ map:fog, transparent:true, depthWrite:false, toneMapped:false }), 34);
  curls.name = 'Mist capsule · billows';
  for (const batch of [drops,curls]) {
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    batch.frustumCulled = false;
    group.add(batch);
  }
  // The rim stays visible while the thicker inner band counts down.
  const segments = 96;
  function rim(width: number, opacity: number) {
    const shape = new THREE.RingGeometry(mistRadius-width,mistRadius,segments,1,PI/2).rotateX(-PI/2);
    const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({
      transparent:true, depthWrite:false, toneMapped:false, opacity, polygonOffset:true, polygonOffsetFactor:-4
    }));
    group.add(mesh);
    return mesh;
  }
  const circle = rim(.049,.68), timer = rim(.098,.84), pulse=rim(.145,.83);
  timer.name = 'Mist capsule · time';
  circle.name='Mist capsule · radius';
  pulse.name='Mist capsule · pulse';
  const mat = new THREE.Matrix4(), angle = new THREE.Euler(), size = new THREE.Vector3();
  const tint = new THREE.Color(), past = new THREE.Vector3();
  function put(batch: typeof curls | typeof drops, x: number, y: number, z: number,
    width: number, height: number, spin: number, color: number) {
    angle.z = spin;
    mat.makeRotationFromEuler(angle).scale(size.set(width,height,1)).setPosition(x,y,z);
    batch.setMatrixAt(batch.count,mat);
    batch.setColorAt(batch.count++,tint.setHex(color));
  }
  function flush(batch: typeof curls | typeof drops) {
    batch.visible = batch.count > 0;
    if (!batch.visible) return;
    batch.instanceMatrix.needsUpdate = true;
    batch.instanceColor!.needsUpdate = true;
  }
  return (s: March, reduced: boolean, fade: number) => {
    const l = s.duel.light, view = s.session!.camera;
    const cloud = l.phase==='cloud', signal = l.phase==='signal', drone = l.source==='drone';
    const age = l.age, time = reduced ? 0 : age;
    const color = drone ? 0x57ffe9 : 0xeaa8ff;
    angle.set(view.pitch,-view.yaw,0,'YXZ');
    ribbon.reset(angle,l.phase==='return' ? 0xffdf71 : color);
    const arrive=l.phase==='arrive';
    const equipped = s.starMist!.glove.taken;
    const showRadius = !equipped || s.session?.mode !== 'free';
    timer.visible = cloud;
    circle.visible = showRadius && (cloud || arrive);
    pulse.visible = !reduced && (arrive || cloud && age<.68);
    if (cloud || arrive) {
      circle.position.set(arrive && !l.drop ? l.toX-l.x : 0,(s.stage===2 ? -.04 : .04)-l.y,
        arrive && !l.drop ? l.toZ-l.z : 0);
      circle.material.color.setHex(equipped && showRadius ? 0xffd973 : arrive ? color : 0x62fff6);
      circle.material.opacity = arrive ? .89 : .68;
      if (pulse.visible) {
        const t=arrive ? (age*1.55)%1 : age/.68;
        pulse.position.copy(circle.position);
        pulse.scale.setScalar(arrive ? .92-.68*t : .12+.88*(1-(1-t)**2));
        pulse.material.opacity=arrive ? .69*sin(PI*t) : .95*(1-t);
        pulse.material.color.setHex(arrive ? color : 0xe2ffff);
      }
    }
    drops.count = curls.count = 0;
    const smoke=l.payload==='triple' || l.payload==='grenade';
    const grenade=l.payload==='grenade';
    const heading=Math.atan2(l.axisZ,l.axisX);
    if (vents) vents.count=0;
    for (const cap of l.vents) {
      if (cap.blocked || (cap.x-l.x)**2+(cap.z-l.z)**2<.04) continue;
      if (!vents) {
        vents=new THREE.InstancedMesh(core.geometry,core.material,2);
        vents.name='Mist capsule · side caps';
        vents.count=0;
        vents.frustumCulled=false;
        vents.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        group.add(vents);
      }
      angle.set(0,-heading,cloud ? PI/2 : cap.side*time*5,'YXZ');
      const lift=cloud ? -.13+(reduced ? 0 : .52*rebound(age)) : 0;
      mat.makeRotationFromEuler(angle).scale(size.set(.26,.67,.26))
        .setPosition(cap.x-l.x,cap.y-l.y+lift,cap.z-l.z);
      vents.setMatrixAt(vents.count++,mat);
    }
    if (vents) {
      vents.visible=vents.count>0;
      if (vents.visible) vents.instanceMatrix.needsUpdate=true;
    }
    angle.set(view.pitch,-view.yaw,0,'YXZ');
    if (cloud) {
      timer.position.copy(circle.position);
      // The glove still changes the countdown cue even with the gold rim hidden.
      if (equipped && !showRadius) timer.material.color.setHex(0xb9a4ff);
      else timer.material.color.copy(circle.material.color);
      timer.geometry.setDrawRange(0, 6 * Math.ceil(segments*Math.max(0,1-age/mistLifetime)));
      // Two low fog banks roll apart and rise in separate eddies.
      // Stagger each pair so the open centre stays visible over the ring.
      const growth = reduced ? 1 : 1 - Math.exp(-age*(grenade ? 13 : 5));
      const heading=Math.atan2(l.toX-l.fromX,l.fromZ-l.toZ);
      // Keep the billboards a little behind the shell in camera space.
      // Otherwise a lengthwise view stacks several translucent layers
      // over the band and washes out the pickup cue on narrow screens.
      const shiftX=.32*sin(view.yaw), shiftZ=-.32*cos(view.yaw);
      // Keep the same cards and screen coverage. Career smoke climbs faster
      // and thickens over the vents. Legacy mist and reduced motion stay light.
      const dense = smoke && !reduced;
      const top = dense ? 1.78 : 1.46;
      const bank = dense ? heading : view.yaw;
      curls.material.opacity = (reduced ? .37 : grenade ? .84 : smoke ? .79 : .61)*fade;
      for (let i=0; i<(reduced ? 8 : 16); i++) {
        const side=i%2 ? 1 : -1, seed=Math.floor(i/2);
        const life=(time*.49+seed*.375)%1, swell=sin(PI*life);
        const eddy=life*2*PI+side*time*.72+seed*2.3;
        const a=bank+.43*sin(heading+PI*life)+side*.43*sin(eddy);
        const r=.39+growth*(1.31*life+.21*swell*cos(eddy));
        const high=seed%2;
        const rise=.025+growth*(life*(high ? top : .53)+.23*sin(eddy)*swell);
        const size=(.67+1.58*growth)*(.04+.96*swell);
        // Lift the lower edge of rotated cards clear of the road.
        const y=Math.max(rise,.43*size-l.y);
        const tint = dense ? (high ? 0xe6e8e5 : i%4 ? 0xb3bcbf : 0x8798a0) :
          (high ? 0xecfaff : i%4 ? 0x80b4c6 : 0x5a8ca9);
        put(curls,shiftX+side*r*cos(a),y,shiftZ+side*r*sin(a),size,size*(high ? 1 : .69),
          side*(life*PI+.45*cos(eddy)),tint);
      }
      if (smoke) {
        // The jets originate in the street frame even when the camera
        // turns. Only the faces of the smoke cards follow the lens.
        for (let i=-1;i<l.vents.length;i++) {
          const cap=i<0 ? l : l.vents[i];
          if (i>=0 && (l.vents[i].blocked || (cap.x-l.x)**2+(cap.z-l.z)**2<.04)) continue;
          for (let j=0;j<(reduced ? 2 : 6);j++) {
            const side=j%2 ? 1 : -1;
            const t=reduced ? .44 : (time*1.48+Math.floor(j/2)/3)%1;
            const r=side*(.11+growth*t*(i<0 ? .86 : .49));
            const span=.11+.54*sin(PI*t);
            put(curls,cap.x-l.x+l.axisX*r, .03+.41*t*t, cap.z-l.z+l.axisZ*r,
              span,span*.75,side*t*2,j%3 ? 0xced6d8 : 0xf7f6e9);
          }
        }
        if (grenade && !reduced && age<.43) {
          const t=age/.43, r=1.31*(1-(1-t)**3), span=.84*(1-t*t);
          for (let i=0;i<8;i++) {
            const a=i*PI/4;
            put(curls,r*cos(a),.22+.66*t+.18*sin(i),r*sin(a),span,span,a+t,
              t<.22 ? 0xffdfad : 0xd8dad5);
          }
        }
      }
      if (!reduced) for (let i=0;i<18;i++) {
        const arc = i*2.4, wave = (time*.46 + i*.37)%1;
        const burst = Math.max(0,1-time/.72);
        const r = .46 + growth*(.63+.33*sin(i+time)) + .32*burst;
        const scale = (.035*sin(PI*wave)+.074*burst)*fade;
        put(drops,r*cos(arc),.72*wave+.41*burst,r*sin(arc),
          scale,scale*1.7,.4*sin(time+i),i%3 ? color : 0xf3feff);
      }
    } else if (signal || (!reduced && l.phase==='arrive' && age<.36)) {
      // A cyan orbit under the drone or a three-point violet crown over
      // the character. Their last light remains at the point of departure.
      const span = signal ? 1 : 1-age/.36;
      const x = signal ? 0 : l.fromX-l.x, y = signal ? 0 : l.fromY-l.y, z = signal ? 0 : l.fromZ-l.z;
      const n = drone ? 8 : 3;
      for (let i=0;i<n;i++) {
        const a = 2*PI*i/n + time*3;
        const w = span*(drone ? .08 : .12);
        if (drone) put(drops,x+.46*cos(a),y,z+.46*sin(a),w,w,0,color);
        else put(drops,x+.20*(i-1)*cos(view.yaw),y+.4-.096*Math.abs(i-1),
          z+.20*(i-1)*sin(view.yaw),w,w,.3*(1-i),color);
      }
    }
    if (!reduced && (l.phase==='arrive' || l.phase==='return')) {
      // No history buffer or frame interpolation; every drop is a sample
      // of this particular flight, including after a restart or camera cut.
      const descent=drone && l.phase==='arrive';
      curls.material.opacity = smoke ? .79 : descent ? .53 : .45;
      for (let i=0;i<16;i++) {
        const back = (i+1)*(l.phase==='return' ? .019 : .033);
        if (back>age) break;
        sampleLight(l,age-back,past);
        past.sub(group.position);
        ribbon.extend(past);
        const w = 1-i/16;
        const tint = l.phase==='return' ? 0xffdc72 : color;
        if (smoke) {
          const radius=.13+.43*(1-w), twist=time*5+i*1.81;
          put(curls,past.x,past.y+.14*(1-w),past.z,radius,radius,twist,
            i%3 ? 0xdce2e2 : 0xb9c6cb);
          if (!(i%2)) for (const cap of l.vents) {
            if (cap.blocked) continue;
            const r=ventSpread(l,age-back)*cap.side;
            if (Math.abs(r)<.2) continue;
            put(curls,past.x+l.axisX*r,past.y+.09*(1-w),past.z+l.axisZ*r,
              radius*.8,radius*.8,-twist,0xd4dedf);
          }
        } else if (descent) {
          // The first puffs remain tight at the vent, then spread in
          // the rotor wash. Use the same sixteen sprites as the cloud.
          const spread=(1-w)*.19, radius=.135+spread*3.1;
          const twist=time*6+i*1.7;
          put(curls,past.x+spread*cos(twist),past.y+.05*(1-w),past.z+spread*sin(twist),
            radius,radius,twist,i%2 ? 0xc5d3d3 : 0xeff5ed);
        } else if (i%2===0) put(curls,past.x,past.y,past.z,w*.59,w*.59,i,tint);
        put(drops,past.x+.07*sin(i*3),past.y+.08*cos(i*2),past.z,
          w*.051,w*.072,time+i,tint);
      }
    }
    ribbon.flush();
    flush(curls);
    flush(drops);
  };
}

// The live drone payload fits over the shared pickup core. Leave a
// sightline through the jacket to its illuminated identification band.
function dronePayload(group: THREE.Group, core: THREE.Mesh) {
  const steel=0xb5c2c5, rubber=0x293843, stripe=0xf3aa34, blue=0x2e7088;
  const rows=[
    [0,-.219,rubber],[.289,-.219,rubber],[.325,-.207,steel],[.325,-.181,steel],
    [.296,-.176,rubber],[.296,-.15,blue],[.297,-.128,blue],[.301,-.12,steel],
    [.305,-.114,steel],[.305,-.104,rubber],[.26,-.097,rubber],
    [.26,.097,rubber],[.305,.104,rubber],[.305,.115,steel],[.294,.124,steel],
    [.294,.147,stripe],[.294,.16,stripe],[.319,.167,rubber],[.323,.182,steel],
    [.289,.19,steel],[.179,.19,blue],[.158,.215,rubber],[0,.215,rubber]
  ];
  const shell=new THREE.LatheGeometry(rows.map(([r,y])=>new THREE.Vector2(r,y)),24);
  const color=new THREE.BufferAttribute(new Float32Array(shell.attributes.position.count*3),3);
  const tint=new THREE.Color();
  for(let i=0;i<color.count;i++) {
    const row=i%rows.length, slice=Math.floor(i/rows.length);
    tint.setHex((row===5 || row===6) && slice%3===0 ? rubber : rows[row][2]);
    color.setXYZ(i,tint.r,tint.g,tint.b);
  }
  shell.setAttribute('color',color);
  const sleeve=new THREE.Mesh(shell,new THREE.MeshStandardMaterial({vertexColors:true,metalness:.42,roughness:.38}));
  sleeve.name='Mist capsule · rolled casing';
  core.add(sleeve);
  // One telescoping carriage and two opposed jaws, all in the live
  // capsule's frame. During release the jaws follow the aircraft, while
  // the capsule keeps the simulation's own position and collision path.
  const rack=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial({
    metalness:.34,roughness:.46
  }),6);
  rack.name='Drone · release cradle';
  rack.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  rack.frustumCulled=false;
  group.add(rack);
  for(let i=0;i<6;i++) rack.setColorAt(i,tint.setHex(i===0 ? steel : i<4 ? rubber : stripe));
  const transform=new THREE.Matrix4();
  return (s:March)=>{
    const l=s.duel.light, d=s.duel.drone;
    sleeve.visible=l.source==='drone';
    const loaded=l.phase==='signal';
    rack.visible=sleeve.visible && d.active && (loaded || l.phase==='arrive' && l.age<.32);
    if (!rack.visible) return;
    const open=loaded ? THREE.MathUtils.smoothstep(l.age,signalDuration-.14,signalDuration) :
      1-THREE.MathUtils.smoothstep(l.age,.09,.32);
    const length=loaded ? Math.max(.024,d.y-l.y-.445) : .215*open;
    rack.position.set(d.x-l.x,d.y-l.y-.226,d.z-l.z);
    rack.rotation.y=d.yaw;
    rack.setMatrixAt(0,transform.makeScale(.087,length,.086).setPosition(0,-length*.5,0));
    rack.setMatrixAt(1,transform.makeScale(.317,.038,.078).setPosition(0,-length,0));
    for(let i=0;i<2;i++) {
      const x=(i ? 1 : -1)*(.134+.054*open);
      rack.setMatrixAt(2+i,transform.makeScale(.025,.117,.056).setPosition(x,-length-.05,0));
      rack.setMatrixAt(4+i,transform.makeScale(.048,.027,.059).setPosition(.9*x,-length-.098,0));
    }
    rack.instanceMatrix.needsUpdate=true;
  };
}

function build(root: THREE.Group, count: number) {
  const shell = capsuleGeometry(), surfaces = capsuleMaterials(), fog = softMap('mist'), glow = softMap('glow');
  function haze(map: THREE.Texture, color: number) {
    return new THREE.Sprite(new THREE.SpriteMaterial({
      map, color, depthWrite: false, transparent: true, toneMapped: false,
      blending: map === glow ? THREE.AdditiveBlending : THREE.NormalBlending
    }));
  }
  const pickup = new THREE.Group(), glove = workGlove();
  const aura = haze(glow, 0xffb539);
  aura.scale.setScalar(2.55);
  const ring = new THREE.Mesh(new THREE.RingGeometry(.82,.91,48).rotateX(-PI/2),
    new THREE.MeshBasicMaterial({ color: 0xffc637, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3 }));
  ring.position.y = .06;
  pickup.add(glove,aura,ring);
  root.add(pickup);
  const capsules = Array.from({ length: count }, (_, i) => {
    const group = new THREE.Group(), live = i===count-1;
    const body = new THREE.Mesh(shell,live ? surfaces.active : surfaces.bonus);
    body.name=live ? 'Mist capsule · shell' : 'Sprint capsule';
    const base = haze(fog,live ? 0x93cada : 0xa4b8cc);
    const vapour = haze(fog,live ? 0xe6ffff : 0xece9db);
    const halo = haze(glow,0xffbc61);
    group.add(base,vapour,halo,body);
    root.add(group);
    return {group,body,base,vapour,halo};
  });
  const live = capsules[count-1].group;
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.66,1.44).rotateX(-PI/2),
    new THREE.MeshBasicMaterial({map:glow, color:0x05111d, transparent:true, depthWrite:false,
      polygonOffset:true, polygonOffsetFactor:-2}));
  shadow.name='Mist capsule · contact';
  live.add(shadow);
  return {pickup,glove,aura,ring,shadow,capsules,updateLive:liveMist(live,fog,capsules[count-1].body),
    payload:dronePayload(live,capsules[count-1].body)};
}

// One short landing bounce and a smaller settling hop. Absolute simulation
// time keeps the contact pose identical across pause, replay and slow frames.
function rebound(age: number) {
  if (age>=.49) return 0;
  const first=age<.31;
  const t=first ? age/.31 : (age-.31)/.18;
  return (first ? .124 : .031)*4*t*(1-t);
}

// All meshes, sprites and maps remain on the street's disposal tree.
export function createStarMist(scene: THREE.Group) {
  const root = new THREE.Group();
  root.name = 'Street mist';
  scene.add(root);
  let pool: ReturnType<typeof build> | undefined;
  return (s: March, reduced: boolean, hidden: boolean) => {
    const mist = s.starMist, view = s.session?.camera;
    root.visible = !!mist && !!view && !hidden && !s.tour?.walking;
    if (!root.visible || !mist || !view) return;
    pool ??= build(root, mist.stars.length + 1);
    const {glove, pickup, ring, shadow, aura, capsules} = pool;
    const t = reduced ? 0 : s.elapsed;
    const pitch = Math.min(0,view.pitch * .8);
    pickup.visible = !mist.glove.taken;
    if (pickup.visible) {
      ring.visible = s.session?.mode !== 'free';
      pickup.position.set(mist.glove.x,0,mist.glove.z);
      glove.position.y = aura.position.y = 1.12 + .08*sin(t*2.3);
      glove.rotation.set(pitch,.31*sin(t*1.7) - view.yaw,-.18,'YXZ');
      ring.scale.setScalar(1 + .05*sin(t*2.3));
    }
    const token = capsules[mist.stars.length], light = s.duel.light;
    token.group.visible = light.phase !== 'idle';
    if (token.group.visible) {
      const cloud = light.phase === 'cloud', held = light.phase === 'held', signal = light.phase === 'signal';
      const age=light.age, returning=light.phase==='return', flying=light.phase==='arrive';
      const fade = cloud ? Math.min(1,Math.max(0,mistLifetime-age)*2.4) : 1;
      const attached = signal && light.source==='drone';
      const charge = signal && !attached && !reduced ? .58+.42*Math.min(1,age/signalDuration) : 1;
      const progress=flying ? age/arrivalDuration : returning ? age/.8 : 0;
      const tumble=flying && light.drop ? Math.max(0,age-light.drop.age)*9 : 0;
      const roll=reduced || attached ? 0 : (flying || returning) ?
        PI*2*(light.source==='drone' && flying ? progress*progress*(3-2*progress) : progress)+tumble :
        cloud ? .32*Math.exp(-age*6)*sin(age*19) : .12*sin(3*t);
      const lift=cloud && !reduced ? rebound(age) : 0;
      const size=held ? .36+.64*(1-Math.min(1,age/.18)) : returning ? .36+.64*Math.min(1,age*5) : charge;
      token.group.position.set(light.x,light.y,light.z);
      token.body.rotation.set(held ? .8*view.pitch : .33*sin(roll),held ? -view.yaw : roll*.5,roll,'YXZ');
      // Narrow the live shell to match its sweep. Keep the three
      // floating bonuses at their original scale on the shared mesh.
      const radius=size*capsuleRadius/.325;
      token.body.scale.set(radius,size,radius);
      token.body.position.y=token.halo.position.y=lift;
      token.body.material.emissive.setHex(signal && light.source==='fnsh' ? 0xd084ff : 0x28fff1);
      token.body.material.emissiveIntensity=1.6+.31*sin(t*4);
      token.halo.material.color.copy(token.body.material.emissive);
      token.halo.material.opacity = reduced ? .33 : .45+.09*sin(t*3.6);
      token.halo.scale.set(.92*size,.91*size,1);
      if (!reduced && cloud && light.payload==='grenade' && age<.18) {
        const flash=1-age/.18;
        token.halo.material.color.setHex(0xffcc85);
        token.halo.material.opacity=.45+.51*flash;
        token.halo.scale.set(1+1.32*flash,1+.69*flash,1);
      }
      const clearance=Math.max(0,light.y+lift-capsuleRestY);
      shadow.visible=cloud || flying && clearance<1.5;
      if (shadow.visible) {
        shadow.position.y=(s.stage===2 ? -.04 : .028)-light.y;
        shadow.scale.setScalar(1+.5*clearance);
        shadow.material.opacity=.76*Math.max(0,1-clearance/1.5)*fade;
      }
      token.base.visible = token.vapour.visible = cloud;
      if (cloud) {
        const dense=!reduced && (light.payload==='grenade' || light.payload==='triple');
        const expand=reduced ? 1 : 1-Math.exp(-age*5);
        token.base.scale.set(1.3+3.2*expand,.54+.95*expand,1);
        token.base.position.y=.13+.34*expand;
        token.base.material.opacity = (dense ? .56 : .42)*fade;
        token.vapour.scale.set(1.6+1.8*expand,1.22+1.03*expand,1);
        token.vapour.position.set(.24*cos(t)+.44*sin(view.yaw),.88,-.44*cos(view.yaw));
        token.vapour.material.opacity = (dense ? .42 : .32)*fade;
      }
      pool.payload(s);
      pool.updateLive(s,reduced,fade);
    }
    for (let i = 0; i < mist.stars.length; i++) {
      const {group,body,base,vapour,halo} = capsules[i];
      const p = mist.stars[i];
      const fade = p.cleared < 0 ? 0 : Math.min(1,(s.elapsed - p.cleared) / starFade);
      group.visible = fade < 1;
      if (!group.visible) continue;
      const beat = sin(2.15*t+p.phase);
      const spread = reduced ? 0 : fade;
      group.position.set(p.x,0,p.z);
      body.visible = p.cleared < 0;
      body.position.y = halo.position.y = 1.28 + .075*beat;
      body.rotation.set(.06*beat,t*.37+p.phase,.15*beat,'YXZ');
      halo.scale.set(1.88+2*spread,1.23+2*spread,1);
      halo.material.opacity = (mist.glove.taken ? .65 : .31) * (1-fade);
      base.position.y = .65 + .11*beat;
      base.scale.set(2.83+spread*3,1.6,1);
      base.material.opacity = .56 * (1-fade);
      vapour.position.set(.29*cos(t+p.phase),1.02-.16*beat,.2);
      vapour.scale.set(1.95+spread*4,1.84,1);
      vapour.material.rotation = .32*beat;
      vapour.material.opacity = .44 * (1-fade);
    }

  };
}
