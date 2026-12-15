import * as T from 'three';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';

type Point = [number,number,number];
type Site = {id:string; p:number[][]; h:number; minHeight?:number; siteUnderConstruction?:boolean; gateEdge?:number};
const palette = new Map<number,T.Color>();
const paletteColour = (hex:number)=>{
  if (!palette.has(hex)) palette.set(hex,new T.Color(hex));
  return palette.get(hex)!;
};

/** Close-range surface relief for mapped active sites only. Keep it below
 * the roof, within 13cm of the wall and in the existing merged trim batch. */
export function siteFormwork(site:Site) {
  const low=site.minHeight ?? 0, height=site.h-low;
  if (!site.siteUnderConstruction || height<2.2) return null;
  const positions:number[]=[], colours:number[]=[];
  const seed = Number(site.id) >>> 0;
  const concrete=[0xb7b3a8,0xa9a9a0,0xbbb8b2][seed%3];
  const metal=[0x647579,0x526b7d,0x6b797d,0x637a74][seed%4];
  function quad(a:Point,b:Point,c:Point,d:Point,hex:number,shade=1){
    const {r,g,b:blue}=paletteColour(hex);
    positions.push(...a,...b,...c,...a,...c,...d);
    for(let i=0;i<6;i++) colours.push(r*shade,g*shade,blue*shade);
  }
  // For newly reviewed footprints, put the detailed gate on the side
  // facing the nearest named street. Retain the longest side elsewhere.
  const front=site.gateEdge===undefined ? undefined : site.p[site.gateEdge];
  const edges=facadeEdges(site.p).filter(e=>e.length>=1.6)
    .sort((a,b)=>Number(b.a===front)-Number(a.a===front)||b.length-a.length);
  let remaining=44;
  for(const [index,e] of edges.entries()){
    if(!remaining) break;
    const {nx,nz,length}=e;
    const count=Math.min(remaining,12,Math.max(1,Math.round(length/4.3)));
    remaining-=count;
    const span=length/count;
    const p=(u:number,y:number,d:number):Point=>[
      e.x+(u-length/2)*nz+nx*d, low+y, e.z-(u-length/2)*nx+nz*d
    ];
    function panel(u:number,v:number,y:number,h:number,d:number,hex:number){
      quad(p(u,y,d),p(v,y,d),p(v,h,d),p(u,h,d),hex);
    }
    // A framed edge projects a little further than the recessed panels.
    function beam(u:number,v:number,y:number,h:number,d:number,hex:number){
      panel(u,v,y,h,d,hex);
      quad(p(u,y,.01),p(u,y,d),p(u,h,d),p(u,h,.01),hex,.72);
      quad(p(v,y,d),p(v,y,.01),p(v,h,.01),p(v,h,d),hex,.72);
      quad(p(u,h,d),p(v,h,d),p(v,h,.01),p(u,h,.01),hex,.94);
      quad(p(u,y,.01),p(v,y,.01),p(v,y,d),p(u,y,d),hex,.6);
    }
    const top=height-.32, fence=Math.min(1.48,top*.58);
    // Cast slab, underside shadow and staggered concrete piers.
    panel(.01,length-.01,.02,top,.012,0x292e30);
    beam(.01,length-.01,top,height-.018,.108,concrete);
    panel(.02,length-.02,top,top+.046,.111,0x757671);
    beam(.012,.16,.03,top,.094,concrete);
    for(let i=0;i<count;i++){
      const start=span*i, end=start+span, l=start+.17, r=end-.17;
      const variant=(seed+index+3*i)%5;
      const gate=i===Math.floor(count/2);
      beam(end-.16,i===count-1?end-.012:end+.15,.03,top,.094,concrete);
      // Keep the front elevation fully detailed. On the returns retain
      // the structural rhythm without modeling every rib and mortar joint.
      if(index>0){
        const infill=variant===0 || variant===3;
        panel(l,r,fence,top-.04,.027,infill?0xad644a:0x385e62);
        if(!infill){
          quad(p(l,fence,.04),p(r,top-.09,.04),p(r,top-.03,.04),p(l,fence+.06,.04),0xaab1ab);
        }
        panel(start+.01,end-.01,.035,fence,.113,i%2?metal:0x5e727b);
        panel(start+.01,end-.01,fence-.063,fence,.122,0xb8c2c1);
        continue;
      }
      // Infill with running bond, or safety mesh on crossed steel braces.
      if (variant===0 || variant===3) {
        const courses=Math.min(6,Math.floor((top-fence-.06)/.21));
        for(let row=0;row<courses;row++){
          const y=fence+row*.21;
          const limit=r-(row===courses-1 ? .45 : 0);
          panel(l,limit,y,y+.198,.033,row%2?0xac634b:0xbf6d4b);
          for(let x=l+(row%2 ? .55 : .28);x<Math.min(limit-.02,l+9);x+=.55) panel(x,x+.018,y,y+.198,.036,0x644539);
        }
      } else {
        if(variant!==1){
          panel(l,r,fence,top-.02,.025,variant===2?0x3c726d:0x3c6665);
          for(let y=fence+.13;y<Math.min(top-.03,fence+2);y+=.18) panel(l,r,y,y+.016,.029,0x395352);
        }
        for(const [a,b] of [[fence,top-.074],[top-.074,fence]]){
          quad(p(l,a,.049),p(r,b,.049),p(r,b+.055,.049),p(l,a+.055,.049),0xbbc3bd);
        }
      }
      // Folded sheet-metal hoarding and a two-leaf work gate.
      const h=gate?Math.min(top-.1,2.12):fence;
      const col=gate?0x374a53:metal;
      panel(start+.01,end-.01,.035,h,.113,col);
      const folds=Math.min(18,Math.ceil(span/.3));
      for(let j=1;j<folds;j++){
        const x=start+span*j/folds;
        quad(p(x-.023,.04,.113),p(x,.04,.119),p(x,h,.119),p(x-.023,h,.113),gate?0x263637:0x445960);
        quad(p(x,.04,.119),p(x+.02,.04,.113),p(x+.02,h,.113),p(x,h,.119),gate?0x526365:0x839493);
      }
      panel(start+.01,end-.01,h-.063,h,.122,0xb8c2c1);
      if(gate){
        const centre=(start+end)/2;
        panel(centre-.05,centre+.05,.04,h,.123,0x253238);
        panel(start+.08,end-.08,h-.46,h-.3,.123,0xe4a23e);
        for(let x=start+.14;x<Math.min(end-.39,start+9);x+=.36){
          quad(p(x,h-.46,.128),p(x+.14,h-.46,.128),p(x+.28,h-.3,.128),p(x+.14,h-.3,.128),0x2b2f33);
        }
        // Galvanised hinges and a sliding bolt, kept inside the trim budget.
        for(const x of [start+.07,end-.07])for(const y of [.32,h-.66]){
          beam(x-.04,x+.04,y,y+.18,.127,0x98a5a5);
        }
        panel(centre-.21,centre+.21,.88,1.03,.124,0x202b2f);
        beam(centre-.16,centre+.14,.93,.98,.128,0xc2ccca);
      }
    }
  }
  if (!positions.length) return null;
  const geo=new T.BufferGeometry()
    .setAttribute('position',new T.Float32BufferAttribute(positions,3))
    .setAttribute('color',new T.Float32BufferAttribute(colours,3))
    .setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(positions.length/3*2),2));
  geo.computeVertexNormals();
  return geo;
}
