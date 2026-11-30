import { Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const names = ['Rotor_FL', 'Rotor_FR', 'Rotor_RL', 'Rotor_RR'];
const duration = 6;
export const civicDronePath = '/assets/tirana-streets/civil-survey-drone.glb';
const ease = x => x * x * (3 - 2 * x);
export function civicDroneFrame(age) {
  if (!Number.isFinite(age) || age < 0 || age >= duration) return null;
  const rise = ease(Math.min(age / 1.4, 1));
  const land = ease(Math.max(0, (age - 4.6) / 1.4));
  return {height: .42 + 1.1 * (rise - land), side: .16 * Math.sin(age * 2) * (rise - land)};
}

export function bindCivicRotors(model) {
  const nodes = names.map(name => model.getObjectByName(name));
  if (nodes.some(node => !node || ![-1, 1].includes(node.userData.spinDirection))) return null;
  return (angle) => nodes.forEach(node => { node.rotation.y = angle * node.userData.spinDirection; });
}
function disposeModel(model) {
  const geometries = new Set(), materials = new Set();
  model.traverse(node => {
    if (!node.isMesh) return;
    geometries.add(node.geometry);
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) materials.add(material);
  });
  model.removeFromParent();
  geometries.forEach(geometry => geometry.dispose());
  materials.forEach(material => material.dispose());
}

// Original fictional drone model. Visual preview only: no simulation entity or player effects.
export class CivicDroneVisual {
  #model;
  #spin;
  #loading;
  #disposed = false;
  #anchor = new Vector3();
  #session;
  #age = Infinity;
  constructor(scene, load = () => new GLTFLoader().loadAsync(civicDronePath)) {
    this.scene = scene;
    this.load = load;
  }
  async preview(anchor, yaw, session) {
    if (this.#disposed || ![anchor.x, anchor.y, anchor.z, yaw].every(Number.isFinite)) return false;
    if (!this.#model) {
      this.#loading ??= this.load().then(({scene}) => {
        const spin = bindCivicRotors(scene);
        if (!spin || this.#disposed) { disposeModel(scene); return false; }
        scene.visible = false;
        scene.scale.setScalar(.48);
        this.#model = scene;
        this.#spin = spin;
        this.scene.add(scene);
        return true;
      }).catch(() => false).finally(() => { this.#loading = undefined; });
      if (!await this.#loading) return false;
    }
    if (this.#disposed) return false;
    this.#anchor.set(anchor.x, anchor.y, anchor.z);
    this.#model.rotation.y = yaw;
    this.#session = session;
    this.#age = 0;
    this.update(0, session);
    return true;
  }
  update(dt, session) {
    if (!this.#model) return;
    if (session !== this.#session) this.#age = Infinity;
    this.#age += Math.max(0, Number.isFinite(dt) ? dt : 0);
    const frame = civicDroneFrame(this.#age);
    this.#model.visible = Boolean(frame);
    if (!frame) return;
    this.#model.position.copy(this.#anchor);
    this.#model.position.y += frame.height;
    this.#model.position.x += frame.side;
    this.#spin(this.#age * 30);
  }
  dispose() {
    this.#disposed = true;
    if (this.#model) disposeModel(this.#model);
    this.#model = undefined;
  }
}
