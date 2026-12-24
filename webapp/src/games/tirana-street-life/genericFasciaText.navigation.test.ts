// @vitest-environment node
import {expect,test} from 'vitest';
import {paintGenericFasciaText} from './genericFasciaText';

function context(){
 const calls:Array<[string,...unknown[]]>=[];let savedFont='';
 const ctx={
  font:'600 27px Arial',textAlign:'center',textBaseline:'middle',
  save(){savedFont=this.font;calls.push(['save']);},
  restore(){this.font=savedFont;calls.push(['restore']);},
  translate(x:number,y:number){calls.push(['translate',x,y]);},
  scale(x:number,y:number){calls.push(['scale',x,y]);},
  measureText(text:string){const px=Number(/([\d.]+)px/.exec(this.font)?.[1]||27);return {width:text.length*px*.58};},
  fillText(...args:unknown[]){calls.push(['fillText',...args]);}
 };
 return {ctx:ctx as unknown as CanvasRenderingContext2D,calls};
}
test('plain unbranded artwork keeps the physical glyph aspect without using Canvas horizontal compression',()=>{
 for(const aspect of [2.5,3.2,5.333,8,10]){
  const {ctx,calls}=context();
  expect(paintGenericFasciaText(ctx,0,0,'LOCAL CAFE',aspect,1)).toBe(true);
  const scale=calls.find(c=>c[0]==='scale')!;
  expect(Number(scale[1])*aspect/(256/48)).toBeCloseTo(1,9);
  expect(scale[2]).toBe(1);
  expect(calls.find(c=>c[0]==='fillText')).toEqual(['fillText','LOCAL CAFE',0,0]);
  expect(calls[0]).toEqual(['save']);expect(calls.at(-1)).toEqual(['restore']);
 }
});
test('unusual or unreadably long sign keeps the prior fallback and restores canvas state',()=>{
 for(const [text,w,h] of [['',3,1],['LOCAL',1,1],['LOCAL',14,1],['LOCAL',NaN,1],['LOCAL',3,0],['A VERY LONG NAME THAT CANNOT FIT ON THIS SMALL SIGN',2,1]] as const){
  const {ctx,calls}=context();
  const font=ctx.font;
  expect(paintGenericFasciaText(ctx,0,0,text,w,h)).toBe(false);
  expect(calls.some(c=>c[0]==='fillText')).toBe(false);
  expect(ctx.font).toBe(font);
 }
});
