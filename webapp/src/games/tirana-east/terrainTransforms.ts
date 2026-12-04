import * as T from 'three';
import {supportNormalAt} from './vehicleSupport.mjs';
import {groundHeight} from './terrainCore.mjs';
const up=new T.Vector3(0,1,0),normal=new T.Vector3(),tilt=new T.Quaternion(),yawRotation=new T.Quaternion();
/** Orient the existing model on its sampled support plane; +Y remains vertical
 * on the urban datum. The caller supplies the asset's original forward offset. */
export function alignVehicle(root:T.Object3D,yaw:number,sample=groundHeight){
 const {x,z}=root.position;
 const support=supportNormalAt(x,z,sample);
 if(!support&&sample===groundHeight&&groundHeight(x,z)<=0)return;
 if(support)normal.set(support.x,support.y,support.z);else normal.copy(up);
 tilt.setFromUnitVectors(up,normal);yawRotation.setFromAxisAngle(up,yaw);root.quaternion.copy(tilt).multiply(yawRotation);
}
