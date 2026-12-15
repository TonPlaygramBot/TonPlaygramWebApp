import type {Bone,Group,Vector3} from 'three';
import type {Car,Point} from '../shared/engine.mjs';
import type {StreetSimulation} from './StreetSimulation.mjs';
type Position=Point & {y:number};
type Transfer={car:Car;side:0|1;exit?:Position;opening:number;progress:number;handle?:Vector3};
export function sampleVehicleTransfer(sim?:StreetSimulation):Transfer|undefined;
export function poseVehicleDoors(group:Group,transfer?:Transfer):void;
export function poseVehicleTransfer(root:Group,bones:ReadonlyMap<string,Bone>,transfer:Transfer,standing:Position,yaw:number):void;
