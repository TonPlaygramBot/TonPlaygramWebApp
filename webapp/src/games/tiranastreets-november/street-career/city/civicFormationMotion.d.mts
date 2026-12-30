type Point={x:number;z:number};
export type CivicWalk=Readonly<{x:number;z:number;length:number}>;
type Layout={center:Point;anchors:Point[]};
export type CivicWalkState={position:number;direction:number;travelled:number;pause:number;lastTime?:number;heading:number};
export type CivicWalkFrame={position:number;phase:number;heading:number;speed:number;dt:number;blocked:boolean};
export function findCivicFormationWalk(groups:Layout[],clear:(p:Point)=>boolean):CivicWalk|null;
export function offsetCivicFormation<T extends Layout>(groups:T[],walk:CivicWalk|null|undefined,distance:number):T[];
export function createCivicWalkState():CivicWalkState;
export function advanceCivicWalk(state:CivicWalkState,walk:CivicWalk|null|undefined,time:number,reduceMotion:boolean,valid:(distance:number)=>boolean):CivicWalkFrame;
