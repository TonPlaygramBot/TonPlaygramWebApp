import type {Input} from './simulation.mjs';
export function steeringStickInput(value:number):number;
export function createHeldRaceInput(): {
  hold(id:string,key:string,value:number|boolean):void;
  release(id:string):void;
  clear():void;
  read():Input;
};
export function isKartGestureActive(amount:number,wasActive:boolean,kind:'drift'|'boost'):boolean;
export function captureKartControl(element:Pick<Element,'setPointerCapture'>,pointerId:number):boolean;
