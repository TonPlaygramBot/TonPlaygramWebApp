import {Box3, Matrix4, Mesh, type Group, type Object3D, type Vector3} from 'three';
import {CIVILIAN_VEHICLE_MODELS} from './shared/vehicleCollection.mjs';
import type {Actor} from './cityBaseRenderer';

type RoadActor = Pick<Actor, 'group' | 'model' | 'wheels' | 'civilianAppearance'>;
type Panel = {mesh: Mesh; position: Mesh['geometry']['attributes'][string]};
type Bounds = {radius: number; panels: Panel[]; children: number};
const prepared = new WeakMap<Group, Bounds>();
const box = new Box3(), local = new Matrix4();

function maxScale(v: Vector3) {
  return Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z));
}

// The wheel partitions retain the source mesh coordinates. Apply their
// translation into hub space *before* bounding them. Then allow any rotation
// about that hub and its steering parent, irrespective of the first sample.
function measure(node: Object3D, panels: Panel[]): number {
  let radius = 0;
  if (node instanceof Mesh) {
    const geometry = node.geometry, position = geometry.attributes.position;
    if ('isSkinnedMesh' in node || 'isInstancedMesh' in node ||
        geometry.morphAttributes.position?.length || !position) return NaN;
    // Body and tyre boxes already exist from fitting the template. Only
    // the two lazily mounted plates might need a tiny new box.
    if (!geometry.boundingBox && position.count <= 8) geometry.computeBoundingBox();
    if (!geometry.boundingBox || geometry.boundingBox.isEmpty()) return NaN;
    if (node.name !== 'Fictional Albanian registration') {
      if (('data' in position ? position.data : position).version !== 0) return NaN;
      panels.push({mesh: node, position});
    }
    local.compose(node.position, node.quaternion, node.scale);
    box.copy(geometry.boundingBox).applyMatrix4(local);
    const {min, max} = box;
    radius = Math.hypot(Math.max(-min.x, max.x), Math.max(-min.y, max.y), Math.max(-min.z, max.z));
  } else if (!('isGroup' in node) && node.type !== 'Object3D') return NaN;
  if (!node.children.length) return radius;
  let children = 0;
  for (const child of node.children) children = Math.max(children, measure(child, panels));
  return Math.max(radius, node.position.length() + maxScale(node.scale) * children);
}

/** For ordinary, undamaged road actors only. The caller excludes the driven
 * car and retains any possible sun caster. Radius is about group.position
 * before the usual CityRelief translation. No vertex scans or world updates. */
export function civilianDrawRadius(actor: RoadActor): number | undefined {
  const root = actor.group, source = root.children[0];
  if (!actor.civilianAppearance || actor.wheels.length !== 4 || !source ||
      source.userData.wheelRigWarning || !root.matrixAutoUpdate) return;
  const id = CIVILIAN_VEHICLE_MODELS[actor.model];
  if ((id !== 'audi' && id !== 'benz' && id !== 'ford' && id !== 'jaguar') ||
      source.children[0]?.userData.asset_id !== id) return;

  let bounds = prepared.get(root);
  if (!bounds || bounds.children !== root.children.length) {
    const panels: Panel[] = [];
    let radius = 0;
    for (const child of root.children) radius = Math.max(radius, measure(child, panels));
    bounds = {radius: radius + .02, panels, children: root.children.length};
    prepared.set(root, bounds);
  }
  // PanelDents uses copy-on-write. A cached body must never hide a newly
  // deformed panel, even if the original pristine template is still shared.
  for (const {mesh, position} of bounds.panels) {
    if (mesh.geometry.attributes.position !== position ||
        ('data' in position ? position.data : position).version !== 0) return;
  }
  const radius = bounds.radius * maxScale(root.scale);
  if (bounds.panels.length && radius > 0 && Number.isFinite(radius)) return radius;
}
