import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { releaseTime } from './artActions.mjs';
import { solveHumanoidLimb } from '../street-career/humanoidRig.mjs';

function panelPrint() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 896;
  const ctx = canvas.getContext('2d')!;
  const tint = ctx.createLinearGradient(0,0,512,0);
  tint.addColorStop(0,'#567f999e');
  tint.addColorStop(.09,'#9fcbdf60');
  tint.addColorStop(.27,'#cee9f427');
  tint.addColorStop(.77,'#829ab634');
  tint.addColorStop(.96,'#d5f4ff85');
  tint.addColorStop(1,'#5b8298ab');
  ctx.fillStyle = tint;
  ctx.fillRect(0,0,512,896);
  ctx.save();
  ctx.transform(1,0,-.24,1,0,0);
  for (const [x,w] of [[50,13],[137,3],[419,71],[496,11],[582,26]]) {
    ctx.fillStyle = '#e2f6ff24';
    ctx.fillRect(x,0,w,896);
  }
  ctx.restore();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#d8f3ff9e';
  ctx.strokeRect(16,16,480,864);
  ctx.fillStyle = '#0d2441';
  ctx.fillRect(16,229,480,184);
  ctx.fillStyle = '#fff';
  ctx.font = '900 106px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('POLICIA',256,331,446);
  ctx.font = '800 53px sans-serif';
  ctx.fillText('F N S H',256,394);
  ctx.fillStyle = '#eb363c';
  for (const x of [32,380]) ctx.fillRect(x,370,100,9);
  // Sparse deterministic scuffs and short glints, baked once for every instance.
  for (let i=0; i<160; i++) {
    const x = i*317 % 510, y = i*147 % 887;
    ctx.strokeStyle = i % 3 ? '#f7fcff38' : '#13213635';
    ctx.lineWidth = i % 9 ? .9 : 1.65;
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(x+Math.sin(i*3.9)*38, y+Math.cos(i*5.1)*22);
    ctx.stroke();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// The sheet, rim and rear details use one curved profile. Cloned officers
// share both meshes, including the scratched plastic and painted lettering.
export function createShield() {
  const group = new THREE.Group();
  group.name = 'FNSH shield';
  const depth = (x:number) => .81 * x*x;
  const columns = 16, rows = 40;
  const sheet = new THREE.PlaneGeometry(.67,1.14,columns,rows).rotateY(Math.PI);
  const p = sheet.getAttribute('position');
  for (let i=0; i<p.count; i++) {
    const y = p.getY(i);
    const corner = Math.max(0,Math.abs(y)-.50);
    const width = .265 + Math.sqrt(Math.max(0,.07**2 - corner**2));
    const x = p.getX(i) * width/.335;
    p.setXYZ(i,x,y,depth(x));
  }
  sheet.computeVertexNormals();
  const map = panelPrint();
  const plastic = new THREE.MeshPhongMaterial({
    map, transparent:true, depthWrite:false, side:THREE.DoubleSide,
    specular:0x9fd3ef, shininess:46, emissiveMap:map, emissive:0x888888
  });
  plastic.forceSinglePass = true;
  group.add(new THREE.Mesh(sheet,plastic));

  const pieces: THREE.BufferGeometry[] = [];
  function paint(g:THREE.BufferGeometry, color:number) {
    const tint = new THREE.Color(color);
    const colors = new Float32Array(g.getAttribute('position').count*3);
    for (let i=0; i<colors.length; i+=3) tint.toArray(colors,i);
    g.setAttribute('color',new THREE.BufferAttribute(colors,3));
    pieces.push(g);
  }
  const points: THREE.Vector3[] = [];
  function outline(x: number, y: number) {
    points.push(new THREE.Vector3().fromBufferAttribute(p,y*(columns+1)+x));
  }
  for (let x=0; x<columns; x++) outline(x,0);
  for (let y=0; y<rows; y++) outline(columns,y);
  for (let x=columns; x>0; x--) outline(x,rows);
  for (let y=rows; y>0; y--) outline(0,y);
  const rim = new THREE.CatmullRomCurve3(points,true);
  paint(new THREE.TubeGeometry(rim,points.length,.013,6,true),0x394e5f);
  for (const s of [-1,1]) {
    const x = s*.155;
    paint(new THREE.CylinderGeometry(.018,.018,.187,8).translate(x,.16,.11),0x222b39);
    for (const y of [.066,.254]) {
      paint(new THREE.BoxGeometry(.046,.032,.103).translate(x,y,.067),0x374357);
      paint(new THREE.SphereGeometry(.012,8,5).translate(x,y,depth(x)-.004),0x9dabb4);
    }
  }
  group.add(new THREE.Mesh(mergeGeometries(pieces)!,new THREE.MeshPhongMaterial({
    vertexColors:true, specular:0x7d8898, shininess:26
  })));
  return group;
}

export function shieldPose(rig: THREE.Object3D, shield: THREE.Group | undefined, seed: number) {
  const mapped = new Map<string,THREE.Bone>();
  const arms = (['left','right'] as const).map(side => {
    const suffix = side === 'left' ? 'L' : 'R';
    function bone(name:string) { return rig.getObjectByName(name+suffix) as THREE.Bone; }
    const upper = bone('upperarm01'), lower = bone('lowerarm01'), wrist = bone('wrist');
    mapped.set(side+'arm',upper);
    mapped.set(side+'forearm',lower);
    mapped.set(side+'hand',wrist);
    const sign = side === 'left' ? -1 : 1;
    const fingers = [];
    for (let i=2; i<=5; i++) {
      for (let j=1; j<=3; j++) {
        const finger = bone('finger'+i+'-'+j);
        fingers.push({finger, open: finger.quaternion.clone(), rotation:finger.quaternion.clone().multiply(
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-sign*(j===1 ? .9 : 1.2))
        )});
      }
    }
    const grip = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI/2,Math.PI-sign*.63,0));
    const open = new THREE.Quaternion().setFromEuler(new THREE.Euler(0,sign*Math.PI/2,sign*.10,'ZXY'));
    return {side,sign,upper,lower,wrist,fingers,grip,open,
      a:upper.quaternion.clone(),b:lower.quaternion.clone(),c:wrist.quaternion.clone()};
  });
  const point = new THREE.Vector3(), orientation = new THREE.Quaternion(), parent = new THREE.Quaternion();
  const target = new THREE.Vector3(), facing = new THREE.Quaternion();
  const delay = .09 * ((seed * .618) % 1);
  let lift = 0, clock = seed*1.31;
  return {
    reset() {
      for (const arm of arms) {
        arm.upper.quaternion.copy(arm.a);
        arm.lower.quaternion.copy(arm.b);
        arm.wrist.quaternion.copy(arm.c);
        if (shield) for (const f of arm.fingers) f.finger.quaternion.copy(f.open);
      }
    },
    update(dt:number,stride:number,alert:number,surrender=0,passAge=-1) {
      clock += dt;
      lift = THREE.MathUtils.damp(lift,THREE.MathUtils.clamp(alert,0,1),5,dt);
      const breath = Math.sin(clock*2.15);
      const sway = Math.sin(clock*6.4)*stride;
      const lower = THREE.MathUtils.smoothstep(surrender,delay,.43+delay);
      const release = THREE.MathUtils.smoothstep(surrender,.20+delay,.77+delay);
      const passing = passAge >= 0 ? THREE.MathUtils.smoothstep(passAge,0,.17)
        * (1-THREE.MathUtils.smoothstep(passAge,releaseTime+.09,.92)) : 0;
      // Let each panel tip away, pivoting on its bottom edge. Hands leave
      // the handles before the panel settles on the pavement.
      if (shield) {
        const tip = THREE.MathUtils.smoothstep(surrender,.31+delay,.75+delay);
        shield.position.set((.014*breath+.03*sway)*(1-lower)-.17*passing,
          THREE.MathUtils.lerp(.972+.134*lift+.008*breath+.036*Math.abs(sway),.605,lower)
            - .57 * (1-Math.cos(tip*Math.PI/2)), -.337+.021*lift - .11*lower - .57*Math.sin(tip*Math.PI/2));
        shield.rotation.set((.067-.05*lift+.009*breath)*(1-lower) - tip*Math.PI/2,
          (.045*Math.sin(clock*1.37)+.06*sway)*(1-lower),(.022*breath+.04*sway)*(1-lower));
        shield.getWorldQuaternion(orientation);
      }
      const body = rig.parent!;
      body.getWorldQuaternion(facing);
      for (const arm of arms) {
        arm.a.copy(arm.upper.quaternion);
        arm.b.copy(arm.lower.quaternion);
        arm.c.copy(arm.wrist.quaternion);
        const sign = arm.sign;
        if (shield) shield.localToWorld(target.set(.18*sign,.16,.209));
        else {
          // Keep the authored stride until called, then signal an open palm.
          const signal = lift * (sign > 0 ? .96 : .56);
          if (release === 0 && signal < .001) continue;
          arm.wrist.getWorldPosition(target);
          target.lerp(body.localToWorld(point.set(sign*.29,1.25,-.41)),signal);
        }
        // When the player passes the rally ball, free one palm and let the
        // other hand keep the panel. Blend out the gesture after release.
        const reach = sign > 0 ? passing : 0;
        if (reach) {
          const pass = THREE.MathUtils.smoothstep(passAge,.23,releaseTime+.09);
          target.lerp(body.localToWorld(point.set(.43,1.11+.22*pass,-.46-.16*pass)),reach);
        }
        if (release > 0) {
          const arc = Math.sin(Math.PI * release);
          target.lerp(body.localToWorld(point.set(sign*(.385+.015*breath),1.69+.02*sign+.012*breath,-.15)),release);
          target.addScaledVector(point.set(.09*sign,0,-.19).applyQuaternion(facing),arc);
        }
        solveHumanoidLimb(rig,mapped,arm.side,target);
        arm.wrist.parent!.getWorldQuaternion(parent).invert();
        if (shield) arm.wrist.quaternion.copy(parent).multiply(orientation).multiply(arm.grip);
        const open = Math.max(reach, shield ? release : Math.max(lift,release));
        arm.wrist.quaternion.slerp(parent.multiply(facing).multiply(arm.open),open);
        if (shield) for (const f of arm.fingers) f.finger.quaternion.copy(f.rotation).slerp(f.open,open);
      }
    }
  };
}
