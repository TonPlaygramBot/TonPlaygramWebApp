type Anchor={x:number;z:number;yaw:number;groundY:number};
export const PYRAMID_SOUTH_STAIR:Readonly<{foot:number;landing:number;steps:number;low:number;high:number;halfWidth:number;approach:number}>;
export function pyramidStairTread(i:number):{z:number;run:number;y:number};
export function pyramidSouthStairHeight(landmark:Anchor|undefined,x:number,z:number):number|undefined;
export function isWalkablePyramidTread(floor:number|undefined,y:number,step?:number):boolean;
export function canEnterPyramidHall(landmark:Anchor|undefined,player:{x:number;z:number;health?:number;carId?:unknown;aircraftId?:unknown;arrest?:unknown;finished?:unknown;failed?:unknown}|undefined,body:{grounded?:boolean;y?:number}|undefined):boolean;
