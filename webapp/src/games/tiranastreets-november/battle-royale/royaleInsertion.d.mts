type XYZ={x:number;y:number;z:number};
export type RoyaleInsertion={target:XYZ;launch:XYZ;fx:number;fz:number;elapsed:number;released:boolean};
export type RoyaleInsertionSample=XYZ&{fx:number;fz:number;heading:number;progress:number;canJump:boolean;autoJump:boolean};
export function createRoyaleInsertion(anchor:{x:number;z:number},world:{surface(x:number,z:number,below?:number):number;clearance(p:XYZ,height:number,radius?:number):boolean;clear(a:XYZ,b:XYZ):boolean}):RoyaleInsertion|null;
export function sampleRoyaleInsertion(route:RoyaleInsertion):RoyaleInsertionSample;
export function advanceRoyaleInsertion(route:RoyaleInsertion,dt:number):RoyaleInsertionSample;
export function releaseRoyaleInsertion(route:RoyaleInsertion,sim:{player:{x:number;z:number;speed:number;carId?:string|null;aircraftId?:string|null};body:{y:number;grounded:boolean;vx:number;vy:number;vz:number};access:{parachute:{packed:boolean;open:boolean};execute(action:{id:string}):boolean}}):boolean;
