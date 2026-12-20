import type {Input} from './simulation.mjs';
export type SteeringProfile='balanced'|'precision'|'quick';
export const steeringProfileKey:string;
export const steeringGasOwner:string;
export function readSteeringGas():boolean;
export function saveSteeringGas(on:boolean):void;
export function steeringProfile(value:unknown):SteeringProfile;
export function readSteeringProfile():SteeringProfile;
export function steeringStickInput(value:number,profile?:SteeringProfile):number;
export function createHeldRaceInput(): {
  hold(id:string,key:string,value:number|boolean):void;
  release(id:string):void;
  clear():void;
  read():Input;
};

export type Pedal = 'throttle'|'coast'|'brake';
type PedalLayout = {left:number;brake:number;gas:number;top:number;slack:number};
export function pedalLayout(brake?:Pick<DOMRect,'left'|'right'>,gas?:Pick<DOMRect,'left'|'right'|'top'>):PedalLayout|null;
export function pedalAt(layout:PedalLayout|null,held:Pedal,x:number,y:number):Pedal;
