// @vitest-environment jsdom
import {expect,test} from 'vitest';
import {CityInput} from '../input';
import {StreetInput} from './StreetInput';
import {captureCityPointer} from '../captureCityPointer';
import {touchAction} from '../touchActions';

function dispatch(target: EventTarget,type: string,key: string,code: string) {
  const event=new KeyboardEvent(type,{key,code,bubbles:true,cancelable:true});
  target.dispatchEvent(event);
  return event.defaultPrevented;
}
test('Space on a focused city HUD button remains a native activation, not a jump or brake',()=>{
  const actions: string[]=[];
  const input=new StreetInput(action=>actions.push(action),()=>{});
  const button=document.createElement('button');
  button.innerHTML='<span>Camera</span>';
  document.body.append(button);
  button.focus();
  try{
    expect(dispatch(button,'keydown',' ','Space')).toBe(false);
    expect(dispatch(button,'keyup',' ','Space')).toBe(false);
    expect(actions).toEqual([]);
    expect(input.readStreet(0,0,true).brake).toBe(false);
  }finally{button.remove();input.destroy();}
});
test('Space still jumps on the playfield and remains the vehicle brake',()=>{
  const actions: string[]=[];
  const input=new StreetInput(action=>actions.push(action),()=>{});
  try{
    expect(dispatch(document.body,'keydown',' ','Space')).toBe(true);
    expect(actions).toEqual(['jump']);
    expect(input.readStreet(0,0,true).brake).toBe(true);
    dispatch(document.body,'keyup',' ','Space');
    expect(input.readStreet(0,0,true).brake).toBe(false);
  }finally{input.destroy();}
});
test('base CityInput behavior for other host modes is unchanged',()=>{
  const input=new CityInput(()=>{});
  const button=document.body.appendChild(document.createElement('button'));
  try{
    expect(dispatch(button,'keydown',' ','Space')).toBe(true);
    expect(input.read(0,true).brake).toBe(true);
  }finally{button.remove();input.destroy();}
});

test('movement, camera and jump can operate together and cancel independently',()=>{
  const actions:string[]=[],look:number[][]=[];
  const input=new StreetInput(action=>actions.push(action),(...delta)=>look.push(delta));
  try {
    expect(input.pointerDown(11,'move',0,0)).toBe(true);
    input.touch.x=.4;input.touch.y=.8;
    expect(input.pointerDown(12,'look',10,10)).toBe(true);
    input.pointerMove(12,19,14);
    const jump=touchAction(()=>actions.push('jump'));
    jump.onPointerDown({pointerType:'touch',button:0,preventDefault(){},stopPropagation(){}} as never);
    jump.onClick({detail:1} as never);
    expect(look).toEqual([[9,4]]);
    expect(actions).toEqual(['jump']);
    expect(input.readStreet(0,0,false)).toMatchObject({x:.4,y:.8});
    input.pointerUp(12);
    expect(input.readStreet(0,0,false)).toMatchObject({x:.4,y:.8});
    window.dispatchEvent(new Event('blur'));
    expect(input.readStreet(0,0,false)).toMatchObject({x:0,y:0});
  } finally {input.destroy();}
});

test('failed capture clears just the affected pointer, leaving other controls active',()=>{
  const input=new StreetInput(()=>{},()=>{});
  try {
    expect(input.pointerDown(1,'move',0,0)).toBe(true);
    input.touch.y=.7;
    expect(input.pointerDown(2,'brake',0,0)).toBe(true);
    expect(input.touch.brake).toBe(true);
    expect(captureCityPointer({setPointerCapture(){throw new DOMException('gone','NotFoundError');}},2,id=>input.pointerUp(id))).toBe(false);
    expect(input.touch.brake).toBe(false);
    expect(input.touch.y).toBe(.7);
    expect(input.pointerDown(2,'brake',0,0)).toBe(true);
  } finally {input.destroy();}
});
