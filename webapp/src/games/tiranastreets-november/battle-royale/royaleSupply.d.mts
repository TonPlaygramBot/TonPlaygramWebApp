type Point={x:number;y:number;z:number};
type Player={x:number;z:number;health:number;armor?:number;carId?:string|null;aircraftId?:string|null;weapon?:string|null;inventory?:Record<string,{ammo:number;reserve:number}>};
type Body={y:number;grounded:boolean};
type World={royaleRoofStairs?:readonly {id:string;roof:Point;start:Point}[];surface:(x:number,z:number,y?:number)=>number;clearance:(p:Point,height:number,radius:number)=>boolean;move:(p:Point,dx:number,dz:number,height:number,step?:number)=>boolean;clear:(a:Point,b:Point,cars:[])=>boolean};
type Road={a:readonly number[];b:readonly number[];w:number;tunnel?:boolean;walk?:boolean;bridge?:boolean;layer?:number};
export type RoyaleSupplyView=Point&{kind:'standard'|'bonus'|'roof';status:'incoming'|'ready';seconds:number;elevation:number;canClaim:boolean;cache?:'medical'|'gear';carrier?:'plane'|'helicopter';flyby?:number};
export class RoyaleSupply {
 constructor(kind?:'standard'|'bonus');
 step(time:number,zone:{x:number;z:number;radius:number},roads:readonly Road[],world:World,terrain:(x:number,z:number)=>number,player:Player):void;
 claim(player:Player,body:Body):boolean;
 view(time:number,player:Player,body:Body):RoyaleSupplyView|undefined;
}

export class RoyaleRoofRecovery {
 step(zone:{x:number;z:number;radius:number},world:World,terrain:(x:number,z:number)=>number):void;
 claim(player:Player,body:Body):boolean;
 view(player:Player,body:Body):RoyaleSupplyView|undefined;
}
export class RoyaleSupplySequence {
 step(...args:Parameters<RoyaleSupply['step']>):void;
 claim(...args:Parameters<RoyaleSupply['claim']>):boolean;
 view(...args:Parameters<RoyaleSupply['view']>):ReturnType<RoyaleSupply['view']>;
}
