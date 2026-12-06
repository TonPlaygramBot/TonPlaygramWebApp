type Choice=Readonly<{id:'direct'|'alternate';label:string;kilometres:string}>;
type Point={x:number;z:number};
export const OPEN_SPRINT_CHOICES:readonly Choice[];
export function openSprintChoice(id:string):Choice|undefined;
export function openSprintMap(points:readonly Point[],alternate?:readonly Point[]):{place(point:Point):[number,number];line:string;alternate?:string}|null;
