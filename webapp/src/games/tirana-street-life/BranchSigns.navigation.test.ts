import {expect,it,vi} from 'vitest';
import {branchSigns} from './branchSigns';
import {ARTERIAL_FRONTAGES} from './arterialFrontageData.mjs';
import {LOCAL_SHOPS} from './districtShops.mjs';
import {arterialFrontageModel} from './arterialFrontageModel.mjs';
import {finishShop,paintShopFace,type ShopFace} from './ReviewedShopFinish';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {MARKET_FRONTAGE_WIDTHS} from '../tirana-neighbourhood/marketFrontagesData.mjs';
import {regionalMarketFrontage} from '../tirana-neighbourhood/marketFrontages.mjs';

it('keeps the glass, handles and original footprint on all seven recoloured frames',()=>{
  const arterial=ARTERIAL_FRONTAGES.concat(LOCAL_SHOPS);
  const framed=branchSigns.filter(row=>row.frame);
  expect(framed).toHaveLength(7);
  for(const row of framed){
    const street=arterial.find(site=>site.id===row.id);
    const site=street??NEIGHBOURHOOD.storefronts.find(s=>s.id===row.id);
    const model=street?arterialFrontageModel(street):
      regionalMarketFrontage(site,MARKET_FRONTAGE_WIDTHS.get(site.id)!);
    const glass=()=>model.parts.filter(p=>p.shopGlass);
    const positions=()=>model.parts.map(p=>[...p.p,...p.s]);
    const before=positions(),panes=structuredClone(glass());
    finishShop(site,model);
    expect(positions()).toEqual(before);
    expect(glass()).toEqual(panes);
    expect(panes).toHaveLength(3);
    expect(model.parts.filter(p=>p.color===parseInt(row.frame!.slice(1),16)).length).toBeGreaterThanOrEqual(5);
  }
});

function draw(name:string){
  const observed=branchSigns.find(r=>r.name===name)!;
  const {bg,fg}=observed;
  const face:ShopFace={observed,bg,fg,p:[0,0,0],yaw:0,s:[3.96,.274,1],text:observed.label??name};
  const words:string[]=[],fills:string[]=[],fonts:string[]=[],lines:string[]=[];
  const ellipse=vi.fn();
  const strokeEdges:number[]=[],textEdges:number[]=[];
  const ctx={
    fillStyle:'',strokeStyle:'',font:'',ellipse,lineWidth:1,
    lineTo(x:number){strokeEdges.push(x+ctx.lineWidth/2);},
    measureText(text:string){return {width:text.length*(ctx.font.includes('11px')?6:17)};},
    fillText(text:string,x:number){
      words.push(text);fonts.push(ctx.font);textEdges.push(x-ctx.measureText(text).width/2);
    },
    fillRect(){fills.push(ctx.fillStyle);},stroke(){lines.push(ctx.strokeStyle);}
  };
  const canvas=new Proxy(ctx,{get:(target,key)=>Reflect.has(target,key)?Reflect.get(target,key):()=>{}});
  paintShopFace(canvas as unknown as CanvasRenderingContext2D,0,0,face);
  return {words,fills,fonts,lines,ellipse,strokeEdges,textEdges};
}

it('keeps the folded One mark left of both the name and the wider street caption',()=>{
  const {strokeEdges,textEdges}=draw('One');
  expect(strokeEdges).toHaveLength(4);
  expect(textEdges).toHaveLength(2);
  expect(Math.max(...strokeEdges)).toBeLessThan(Math.min(...textEdges));
});

it('uses the dated shop wording, motifs and local colours for each sign',()=>{
  const one=draw('One');
  expect(one.words).toEqual(['one','Rr. Sulejman Delvina']);
  expect(one.lines).toEqual(['#efa82f','#faf8f5']);
  const optician=draw('Optik-A');
  expect(optician.words).toEqual(['opti']);
  expect(optician.ellipse).toHaveBeenCalledTimes(2);
  expect(draw('KFC').fills).toEqual(['#df2539']);
  expect(draw('Neptun').fills).toEqual(['#ce3a35']);
  const coffee=draw('Mulliri i vjetër');
  expect(coffee.words.join('')).toBe('mulliri plus');
  expect(coffee.fonts[1]).toContain('italic');
});
