type RivalStyle='straight-pass'|'inside-line'|'late-braker';
type Route='direct'|'alternate';
type Profile=Readonly<{name:string;style:RivalStyle;route:Route;lane:number}>;
type Point={x:number;z:number};
type Peer=Point&{id?:string;speed:number;finished?:boolean;retired?:boolean;disconnected?:boolean;
 yaw?:number;velocityYaw?:number;bodyWidth?:number};
type Rival=Peer&{yaw:number;boost?:number;yawRate?:number;wallContact?:boolean;roamRecovery?:Point;
 recoveryAt?:number;waterRecovery?:number};
type Gate=Point&{dx:number;dz:number;distance:number;halfWidth:number};
type Input={steer:number;throttle:boolean;brake:boolean;reverse:boolean;boost:boolean;drift:boolean;recover?:boolean};
export const CITY_SPRINT_RIVAL_PROFILES:readonly Profile[];
export function citySprintRivalProfile(slot:number):Profile;
type Course={path:readonly {a:readonly number[];b:readonly number[];width:number}[]};
export function createCitySprintRivalPolicy(course:Course,slot:number):
 {profile:Profile;readonly route:Route;readonly progress:number;adoptCourse(course:Course,route:Route,racer:Point,gate?:Gate):void;next(racer:Rival,time:number,peers?:readonly Peer[],dt?:number,gate?:Gate):Input};
