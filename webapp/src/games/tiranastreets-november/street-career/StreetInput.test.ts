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

test('two holds share one drag, rebase beneath the free camera and release independently',()=>{
  const deltas:number[][]=[];
  const input=new StreetInput(()=>{},(...v)=>deltas.push(v));
  try {
    input.pointerDown(1,'fire',10,12);
    input.pointerDown(2,'fire',100,210);
    input.pointerMove(1,15,9);
    input.pointerMove(2,106,213);
    input.pointerDown(3,'look',4,6);
    input.pointerMove(1,40,13);
    input.pointerMove(2,140,234);
    input.pointerMove(3,6,9);
    input.pointerUp(3);
    input.pointerMove(1,42,14);
    input.pointerUp(1);
    expect(input.touch.fire).toBe(true);
    input.pointerMove(2,139,232);
    expect(deltas).toEqual([[5,-3],[2,3],[2,1],[-1,-2]]);
    input.pointerUp(2);
    expect(input.touch.fire).toBe(false);
  } finally {input.destroy();}
});

test('a delayed release cannot clear a reused pointer from another control, pagehide clears every owner',()=>{
  const input=new StreetInput(()=>{},()=>{});
  try {
    input.pointerDown(1,'gas',1,0);
    input.pointerDown(2,'brake',2,0);
    input.pointerDown(3,'move',3,0);
    input.touch.x=.45;
    input.releaseButton('gas');
    expect(input.pointerDown(1,'reverse',0,0)).toBe(true);
    input.pointerUp(1,'gas');
    expect(input.readStreet(0,0,true)).toMatchObject({x:.45,y:-1,brake:true});
    window.dispatchEvent(new Event('pagehide'));
    expect(input.readStreet(0,0,true)).toMatchObject({x:0,y:0,brake:false});
    expect(input.pointerDown(3,'move',1,2)).toBe(true);
  } finally {input.destroy();}
});

test('X requests a contextual vault once and does not trigger inside a drop selector',()=>{
  const actions:string[]=[];
  const input=new StreetInput(action=>actions.push(action),()=>{});
  const select=document.body.appendChild(document.createElement('select'));
  try{
    expect(dispatch(select,'keydown','x','KeyX')).toBe(false);
    expect(dispatch(document.body,'keydown','x','KeyX')).toBe(true);
    window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyX',repeat:true}));
    expect(actions).toEqual(['vault']);
  }finally{select.remove();input.destroy();}
});

test('district fire edges preserve quick taps and cancel only the last captured contact',()=>{
  const events:string[]=[];
  const input=new StreetInput(()=>{},()=>{},edge=>events.push(edge));
  try {
    input.pointerDown(1,'fire',0,0);
    input.pointerUp(1,'fire');
    input.pointerUp(1,'fire',true); // implicit lostpointercapture after pointerup
    expect(events).toEqual(['down']);
    input.pointerDown(2,'fire',0,0);
    input.pointerDown(3,'fire',0,0);
    input.pointerUp(3,'fire',true);
    expect(input.touch.fire).toBe(true);
    expect(events).toEqual(['down','down']);
    input.pointerUp(2,'fire',true);
    expect(events).toEqual(['down','down','cancel']);
    expect(input.touch.fire).toBe(false);
  } finally {input.destroy();}
});
