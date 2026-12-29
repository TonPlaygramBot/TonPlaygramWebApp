import * as T from 'three';
import { calibrateHumanoidFist, solveHumanoidGrip } from '../humanoidHands.mjs';
import { BusinessAttendant } from './BusinessAttendant';
import { BusinessRoom } from './BusinessRoom';
import { CAR_Z, WASH_LANES } from './washFittings';

const up = new T.Vector3(0, 1, 0);
const forward = new T.Vector3(-1, 0, 0);
const inward = new T.Vector3(0, 0, 1);
const outward = new T.Vector3(0, 0, -1);
const smooth = T.MathUtils.smoothstep;

// The film follows the actual paint, glass and trim. Project in metres so
// the suds join across panel seams and flow down the sides independently of UVs.
function coat(material: T.MeshStandardMaterial, time: T.IUniform<number>) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.washTime = time;
    shader.vertexShader =
      'varying vec3 vWash;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
       vec4 washPoint = vec4(transformed, 1.);
       #ifdef USE_INSTANCING
        washPoint = instanceMatrix * washPoint;
       #endif
       vWash = (modelMatrix * washPoint).xyz;`
      );
    shader.fragmentShader =
      `
      varying vec3 vWash;
      uniform float washTime;
      float grain(vec2 p) {
        vec3 h = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        h += dot(h,h.yzx+33.33);
        return fract((h.x+h.y)*h.z);
      }
      float froth(vec2 p) {
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(grain(i),grain(i+vec2(1,0)),f.x),
                   mix(grain(i+vec2(0,1)),grain(i+1.),f.x),f.y);
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
       vec2 st=vWash.xz + vec2(.27,1.)*(vWash.y+.05*washTime);
       float suds=froth(st*6.)*.52+froth(st*21.)*.29+froth(st*81.)*.19;
       float layer=smoothstep(0.,6.,washTime)-smoothstep(7.,12.8,washTime);
       float edge=suds+.16*vWash.y+layer*.84-1.04;
       float foam=smoothstep(.29,.42,edge)*smoothstep(.26,.68,vWash.y);
       diffuseColor=mix(diffuseColor,vec4(vec3(.66,.79,.88)*(.57+suds*.72),1.),foam);`
        )
        .replace(
          '#include <metalnessmap_fragment>',
          '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.-foam;'
        )
        .replace(
          '#include <opaque_fragment>',
          `
      // Approximate reflection of the ceiling strips on the wet finish.
      vec3 bounce=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      vec2 ceiling=vWash.xz + bounce.xz*(3.4-vWash.y)/max(.1,bounce.y);
      float bar=abs(fract((ceiling.y+.74)/2.78+.5)-.5);
      float gloss=smoothstep(.05,.25,bounce.y)*(1.-foam)*(1.-roughnessFactor);
      outgoingLight+=vec3(.72,.87,1.)*gloss*(.07+.32*(1.-smoothstep(.01,.045,bar)));
      #include <opaque_fragment>
    `
        );
  };
}

function preview(x: number, colour: number) {
  // A small hatchback remains usable if the optional street GLB is unavailable.
  const car = new BusinessRoom(0, () => {});
  car.box(colour, x, 0.57, CAR_Z, 1.72, 0.63, 4);
  car.box(0x223647, x, 1.14, CAR_Z - 0.28, 1.55, 0.62, 2.38);
  car.box(colour, x, 1.46, CAR_Z - 0.28, 1.56, 0.07, 2.39);
  car.box(0x18222a, x, 0.46, CAR_Z + 2, 1.23, 0.27, 0.04);
  for (const side of [-1, 1]) {
    car.box(0xe6f1dc, x + side * 0.61, 0.75, CAR_Z + 2, 0.4, 0.12, 0.05);
    for (const end of [-1, 1]) {
      car.part(
        'round',
        0x19222a,
        x + side * 0.81,
        0.33,
        CAR_Z + end * 1.3,
        0.66,
        0.2,
        0.66,
        0,
        0,
        Math.PI / 2
      );
      car.part(
        'round',
        0x9ba5a7,
        x + side * 0.91,
        0.33,
        CAR_Z + end * 1.3,
        0.41,
        0.03,
        0.41,
        0,
        0,
        Math.PI / 2
      );
    }
  }
  car.build();
  return car;
}

export class WashBay {
  readonly worker: BusinessAttendant;
  private readonly stage = new T.Group();
  private readonly time = { value: 0 };
  private readonly clothes = new Set<T.MeshStandardMaterial>();
  private readonly materials = new Set<T.MeshStandardMaterial>();
  private readonly colour: number;
  private readonly x: number;
  private fallback?: BusinessRoom;
  private vehicleReady = false;
  private readonly hardware = new T.InstancedMesh(
    new T.CylinderGeometry(0.5, 0.5, 1, 9),
    new T.MeshStandardMaterial(),
    16
  );
  private readonly spray = new T.InstancedMesh(
    new T.SphereGeometry(0.5, 6, 4),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.7,
      depthWrite: false
    }),
    128
  );
  private readonly hand = new T.Vector3();
  private readonly grip = new T.Vector3();
  private readonly end = new T.Vector3();
  private readonly axis = new T.Vector3();
  private readonly hit = new T.Vector3();
  private readonly a = new T.Vector3();
  private readonly b = new T.Vector3();
  private readonly helper = new T.Object3D();
  private readonly tint = new T.Color();

  constructor(
    scene: T.Scene,
    source: (index: number) => T.Object3D | undefined,
    seed: number,
    private readonly vehicle: () => T.Object3D | undefined,
    private readonly lane: number
  ) {
    this.x = WASH_LANES[lane];
    this.colour = [0xbc3525, 0x327cba, 0x156060, 0x9a3748][(seed + lane) % 4];
    this.worker = new BusinessAttendant(source, seed + lane, (root, bones, t) => this.pose(root, bones, t));
    this.worker.group.position.set(this.x + 2.05, 0, -1.83);
    this.worker.group.rotation.y = -Math.PI / 2;
    this.hardware.name = 'Wash lance and hose';
    this.spray.name = 'Pressure spray';
    for (const batch of [this.hardware, this.spray]) {
      batch.visible = false;
      batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
      batch.boundingSphere = new T.Sphere(new T.Vector3(this.x + 1, 1.5, -2.4), 2.6);
    }
    this.stage.add(this.worker.group, this.hardware, this.spray);
    scene.add(this.stage);
  }

  private setCar() {
    const source = this.vehicle();
    if (!source && this.fallback) return false;
    if (source) {
      this.fallback?.group.removeFromParent();
      this.fallback?.dispose();
      this.fallback = undefined;
      // Geometry, textures and the street model remain renderer-owned.
      const body = source.clone();
      body.position.set(this.x, 0, CAR_Z);
      body.name = 'Wash vehicle';
      body.traverse((o) => {
        if (!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial)) return;
        const m = o.material.clone();
        if (m.name === 'Car_Paint') {
          m.color.setHex(this.colour);
          m.metalness = 0.26;
        }
        coat(m, this.time);
        this.materials.add(m);
        o.material = m;
      });
      this.stage.add(body);
      this.vehicleReady = true;
    } else {
      this.fallback = preview(this.x, this.colour);
      this.fallback.group.traverse((o) => {
        if (o instanceof T.Mesh && o.material instanceof T.MeshStandardMaterial) coat(o.material, this.time);
      });
      this.stage.add(this.fallback.group);
    }
    return true;
  }

  update(camera: T.Vector3, yaw: number, dt: number, reduced: boolean) {
    const p = this.worker.group.position;
    // A bay fully behind the visitor cannot animate or force a new frame.
    const inView = (camera.x - this.x) * Math.sin(yaw) + (camera.z - CAR_Z) * Math.cos(yaw) > -3.5;
    const changed = this.stage.visible !== inView;
    this.stage.visible = inView;
    if (!inView) return changed;
    const loaded = !this.vehicleReady && this.setCar();
    return this.worker.update(camera.x - p.x, camera.z - p.z, dt, reduced) || changed || loaded;
  }

  private rod(from: T.Vector3, to: T.Vector3, width: number, tint: number) {
    const mesh = this.hardware;
    this.helper.position.lerpVectors(from, to, 0.5);
    this.helper.scale.set(width, from.distanceTo(to), width);
    this.helper.quaternion.setFromUnitVectors(up, this.b.subVectors(to, from).normalize());
    this.helper.updateMatrix();
    mesh.setMatrixAt(mesh.count, this.helper.matrix);
    mesh.setColorAt(mesh.count++, this.tint.setHex(tint));
  }

  private pose(root: T.Group, bones: Map<string, T.Bone>, elapsed: number) {
    if (!this.hardware.visible) {
      calibrateHumanoidFist(bones, 'left');
      calibrateHumanoidFist(bones, 'right');
      // Colour only this working copy. Other citizens keep their outfits.
      root.traverse((o) => {
        if (!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial)) return;
        if (!o.material.name.includes('Outfit_')) return;
        const m = o.material.clone();
        const shirt = m.name.includes('Top');
        m.color.setHex(shirt ? (this.lane ? 0x195978 : 0xe28523) : 0x223b52);
        this.clothes.add(m);
        o.material = m;
      });
      bones.get('spine1')?.rotateX(0.12);
      bones.get('head')?.rotateX(0.16);
    }
    const t = (this.time.value = (elapsed + 3.9 + this.lane * 7) % 14);
    const soap = t < 6.5;
    const sweep = (1 - Math.cos(elapsed * 2.15)) * 0.5;
    const { hand, grip, hit, axis, end, a, hardware, spray, helper, x } = this;
    hand.set(x + 1.81, 1.16 + 0.18 * sweep, -1.91);
    // Measured Ford bonnet and windscreen profile in the +Z vehicle frame.
    const height = this.fallback ? 0.9 : 0.84 + 0.32 * sweep + 0.07 * smooth(sweep, 0.74, 1);
    hit.set(x + 0.24 + 0.32 * Math.sin(elapsed * 1.49), height, -1.65 - 1.05 * sweep);
    axis.subVectors(hit, hand).normalize();
    grip.copy(hand).addScaledVector(axis, 0.19);
    end.copy(hand).addScaledVector(axis, 0.64);
    // Pose both palms around the moving trigger and forward grip. The
    // rig is reused between ticks, so close the fingers only on first pose.
    const curl = hardware.visible ? 0 : 1;
    solveHumanoidGrip(root, bones, 'right', hand, forward, inward, curl);
    solveHumanoidGrip(root, bones, 'left', grip, forward, outward, curl);
    hardware.visible = true;
    hardware.count = 0;
    this.rod(hand, end, 0.024, 0xbac8d6);
    this.rod(hand, a.copy(grip).addScaledVector(axis, 0.08), 0.074, 0x253239);
    this.rod(grip, a.copy(hand).addScaledVector(axis, 0.095), 0.079, 0xff9e12);
    this.rod(end, a.copy(end).addScaledVector(axis, -0.09), 0.056, 0x172a36);
    this.rod(hand, a.copy(hand).addScaledVector(up, -0.15), 0.051, 0x172a36);
    const hose = this.grip.copy(a);
    for (let i = 1; i <= 10; i++) {
      const u = i / 10;
      a.set(
        hand.x + 0.47 * Math.sin(2.18 * u),
        T.MathUtils.lerp(hand.y - 0.15, 3.3, u * u) - 0.75 * Math.sin(Math.PI * u),
        hand.z - u * 0.89
      );
      this.rod(hose, a, 0.027, 0x17232c);
      hose.copy(a);
    }
    hardware.instanceMatrix.needsUpdate = true;
    hardware.instanceColor!.needsUpdate = true;

    spray.visible = true;
    spray.material.color.setHex(soap ? 0xf6fdff : 0x6ad9fc);
    spray.material.opacity = soap ? 0.82 : 0.7;
    helper.quaternion.setFromUnitVectors(up, axis);
    for (let i = 0; i < spray.count; i++) {
      const u = (elapsed * (soap ? 2.8 : 5.4) + i * 0.618034) % 1;
      const angle = i * 2.4;
      if (i < 80) {
        const spread = (u * (soap ? 0.135 : 0.086) * (i % 9)) / 9;
        helper.position.lerpVectors(end, hit, u);
        helper.position.y += spread * Math.sin(angle) - 0.045 * u * u;
        helper.position.z += spread * Math.cos(angle);
        if (soap) helper.scale.setScalar(0.035 + 0.049 * u);
        else helper.scale.set(0.013, 0.17, 0.013);
      } else {
        helper.position.copy(hit);
        helper.position.x += Math.cos(angle) * u * 0.33;
        helper.position.z += Math.sin(angle) * u * 0.37;
        helper.position.y += u * (0.8 + 0.29 * Math.sin(i) - 1.09 * u);
        helper.scale.setScalar((soap ? 0.07 : 0.034) * (1 - u * 0.8));
      }
      helper.updateMatrix();
      spray.setMatrixAt(i, helper.matrix);
    }
    spray.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.worker.dispose();
    this.fallback?.dispose();
    for (const mesh of [this.hardware, this.spray]) {
      mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    for (const material of this.clothes) material.dispose();
    this.clothes.clear();
    for (const material of this.materials) material.dispose();
    this.materials.clear();
    this.stage.removeFromParent();
    this.stage.clear();
  }
}
