import type {StreetSimulation} from './StreetSimulation.mjs';
import type {Aircraft,Car,Point,Player,NPC} from '../shared/engine.mjs';
export class CombatSimulation {
 constructor(sim:StreetSimulation);
 missiles: ({id:number;age:number;direction:Point&{y:number}}&Point&{y:number})[];
 fires:Map<string,{car:Car;until:number;street?:{fire:{age:number}|null}}>;
 response?:{truck?:import('./city/FireEngine').EnginePose};
 fixtureFires:Map<string,Point & {y:number;until:number}>;
 streetImpact(hit:{point:Point & {y:number};objectId:string;kind:string;normal?:Point & {y:number}},weapon:'chalk'|'ink'|'flare',dir:Point & {y:number},car?:Car):void;
 fireSources(viewer:Point):(Point & {y:number})[];
 emit(kind:string,point:Point&{y:number},extra?:Record<string,unknown>):void;
 actorHit(target:Player|NPC,attacker?:Player|NPC):void;
 launch(aircraft:Aircraft,yaw:number,pitch:number,targetId?:string|null):boolean;
 impact(hit:{point:Point&{y:number};kind:string;objectId?:string},amount?:number,explosive?:boolean):void;
 damageVehicle(car:Car,amount:number,owner?:Player|NPC,cause?:'collision'|'bullet'|'explosive'|'heat'):void;
 step(dt:number):void;
}
