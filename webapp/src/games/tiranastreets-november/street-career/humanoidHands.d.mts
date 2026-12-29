import type {Object3D} from 'three';
export function poseHumanoidHandGrip<J extends {bone:Object3D}>(root:Object3D,get:(name:string)=>J|undefined,remember:(joint:J)=>void,side:'R'|'L',pitch:number,amount:number):void;

import type {Bone,Quaternion,Vector3} from 'three';
export function calibrateCareerPalms(root:Object3D,bones:Map<string,Bone>):void;
export function alignCareerPalm(bones:Map<string,Bone>,side:'left'|'right',weight:number):void;
export function humanoidPalmPoint(bones:Map<string,Bone>,side:'left'|'right',out?:Vector3):Vector3;
export function solveHumanoidGrip(root:Object3D,bones:Map<string,Bone>,side:'left'|'right',target:Vector3,along:Vector3,normal:Vector3,curl?:number,visualReach?:{inward:Vector3;meters:number}):boolean;

export function poseHumanoidFist(root:Object3D,bones:Map<string,Bone>,side:'left'|'right',amount?:number,displayRest?:ReadonlyMap<Bone,Quaternion>):void;
export function curlHumanoidFingers(root:Object3D,bones:Map<string,Bone>,side:'left'|'right',normal:Vector3,curl?:number):void;

export function calibrateHumanoidFist(bones:Map<string,Bone>,side:'left'|'right'):boolean;

export function mapTuriHandAnatomy(bones:Map<string,Bone>):Map<string,Bone>;
export function correctTuriWalkFingers(bones:Map<string,Bone>,weight?:number):void;
export function turiFistWeight(guard:boolean,punchPhase:number|null,selected:boolean):number;
export function blendTuriFreeHand(bones:Map<string,Bone>,side:'left'|'right',closure:number,weight:number):boolean;

export function poseTuriHeldHand(bones:Map<string,Bone>,side:'left'|'right',rest:ReadonlyMap<Bone,Quaternion>,grip:number,release:number,indexRelease:number,shotAge:number):boolean;
