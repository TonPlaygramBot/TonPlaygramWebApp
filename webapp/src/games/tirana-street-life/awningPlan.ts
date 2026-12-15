import {hash} from '../tirana-city-completion/placementCore.mjs';
import {reviewedCafeAwning} from './outdoorCafeCore.mjs';
import {shopCanvasMount,type StreetPart} from './streetModels.mjs';

type Source={id:string;kind?:string;shop?:string|null;food?:boolean;width:number;shallowMount?:boolean;lowGallery?:boolean;visualStyle?:string;facadeEntrance?:boolean};
type Host={id:string;type:string;parts:StreetPart[];trim?:StreetPart[]};
export type Cloth={width:number;back:number;depth:number;top:number;drop:number;color:number;pattern:number;reverse?:boolean;mount?:number};
export type Cover={spans:Cloth[];replace:Set<StreetPart>};
const food=new Set(['bar','pub','restaurant','cafe','bakery','fast_food','ice_cream','pastry']);
const dyes=[0x8f3443,0x215948,0x2b526d,0x935339,0x6c3341,0x416365,0xa74d36,0x7a6341];

export function cafeKitCover(id:string):Cloth{
  // Local width is scaled by the existing four-metre Blender kit instance.
  const seed=hash(id);
  return {width:4,back:.085,depth:1.45,top:2.943,drop:.358,
    color:id==='node/7699528589'?0x81222a:dyes[seed%8],pattern:(seed>>>8)%4};
}

/** Select the complete old roof assembly, never the door, glass, sign or
 * tables. A rejected close slot leaves every piece of the old roof intact. */
export function awningPlan(host:Host,site?:Source):Cover|undefined{
  const {parts,id,type}=host;
  if(type==='todi-venue'&&id==='node/6824109986'){
    const replace=new Set(parts.filter(p=>Math.abs(p.pitch??0)===.178||
      (p.p[1]===2.628&&Math.abs(p.p[2])===2.607)));
    if(replace.size!==72)return;
    const wing={width:7.326,back:0,depth:2.629,top:3.233,drop:.713,color:0x274838,pattern:4};
    return {replace,spans:[wing,{...wing,reverse:true}]};
  }
  if(type==='cafe-outdoor'&&id.startsWith('motta-garden-awning/')){
    const panel=parts[0];
    if(panel?.pitch!==.09)return;
    const replace=new Set(parts.filter(p=>p.pitch===.09||p===parts[1]));
    return {replace,spans:[{width:panel.s[0],back:-1.04,depth:2.08,top:2.633,
      drop:.429,color:panel.color,pattern:0}]};
  }
  if(!site||site.visualStyle||site.facadeEntrance||!Number.isFinite(site.width)||site.width<1.8)return;
  const seed=hash(id),color=dyes[seed%8],pattern=(seed>>>7)%4;
  if(type==='storefront'){
    const i=parts.findIndex(p=>p.pitch===.12&&p.s[2]>.7);
    if(i>=0){
      const panel=parts[i],front=parts[i+1];
      if(!front||front.s[0]!==panel.s[0]||parts.length<i+4)return;
      // The single-storey gallery places its fascia lower. Anchor the
      // near fabric to the same rail and hem as the distant cloth.
      if(site.lowGallery){
        const top=panel.p[1]+Math.sin(panel.pitch??0)*panel.s[2]/2;
        return {replace:new Set(parts.slice(i,i+4)),spans:[{width:panel.s[0],
          back:panel.p[2]-panel.s[2]/2,depth:panel.s[2],top,
          drop:top-front.p[1]+front.s[1]/2,color:panel.color,pattern:0}]};
      }
      const reviewed=reviewedCafeAwning(site);
      const replace=new Set(parts.slice(i,i+4));
      // Legacy seam bars and the central market's applied stripes are
      // already incorporated into the close fabric mesh.
      for(const p of host.trim??[])if(p.pitch===.12||p.pitch===-.18||(p.p[1]>2.5&&p.p[2]>.87))replace.add(p);
      const market=host.trim?.some(p=>p.pitch===.12&&p.s[0]>.1);
      // The wall datum includes the backing trim. Start the moving cloth
      // at the face of the posts without moving its leading edge.
      return {replace,spans:[{width:panel.s[0],back:panel.p[2]-panel.s[2]/2,depth:panel.s[2],mount:shopCanvasMount.open,
        top:2.885,drop:2.885-(front.p[1]-front.s[1]/2),color:reviewed?.color??(market?panel.color:color),
        pattern:reviewed?0:market?1:pattern}]};
    }
  }
  // Narrow inserts stay rolled up against the existing frame. They have no
  // new street projection, seating, ground posts or inferred tenant copy.
  if(site.lowGallery)return;
  if(!(site.food||food.has(site.shop||site.kind||'')))return;
  const arterial=type==='arterial-storefront';
  if(!arterial&&!(type==='storefront'&&site.shallowMount))return;
  if(!parts.some(p=>p.shopGlass||p.shape==='glass'))return;
  const rolled=arterial?{top:2.345,drop:.153,back:.106,depth:.038}
                       :{top:2.914,drop:.18,back:shopCanvasMount.rolled,depth:.064};
  return {replace:new Set(),spans:[{...rolled,width:site.width-.19,color,pattern}]};
}
