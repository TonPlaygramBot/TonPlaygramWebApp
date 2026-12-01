import * as T from 'three';

/** Keep the visible tire patch on the road while the fitted GLB body banks.
 * Reparent steer pivots, not their wheel meshes, to retain native steering axes. */
export function isolateKartWheelContacts(
  model:T.Group, body:T.Object3D, wheels:readonly T.Object3D[], front:readonly T.Object3D[]
){
  if(body===model)return;
  const anchors=new Set(wheels.map(wheel=>front.find(pivot=>pivot===wheel.parent)??wheel));
  if(!anchors.size)return;
  const contacts=new T.Group();
  contacts.name='Authored wheel contacts';
  model.add(contacts);
  model.updateMatrixWorld(true);
  anchors.forEach(anchor=>contacts.attach(anchor));
}
