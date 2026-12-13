import type {WestStyle} from './housingWestSites';

type P=[number,number,number];
type Quad=(a:P,b:P,c:P,d:P,tint:number)=>void;
type Face=(left:number,right:number,bottom:number,top:number,depth:number,tint:number)=>void;
type Slats=(left:number,right:number,bottom:number,top:number,depth:number,tint:number,spacing:number)=>void;
export type BayPanels={quad:Quad;face:Face;slats:Slats};
const cream=0xe3dac6,iron=0x343b3d;
// Weathered finishes on older residential shells, not measured paint colours.
// The wash is a multiplicative tint over the original CC0 plaster surface.
export const westFinishes={
  dhjetori:{wash:0xe6b87c,lacquer:[0x687e7a,0xb25f43,0x537375],shade:0xb84f32},
  kavaja:{wash:0xdb9982,lacquer:[0x547368,0x976346,0x335856],shade:0x3b7664},
  myslym:{wash:0xf1c893,lacquer:[0x39695d,0x69534b,0x526579],shade:0x395579},
  blloku:{wash:0x96b1ae,lacquer:[0x52706a,0x48596a,0x926b51],shade:0x973b43}
};
export function westBayPlan(seed:number,edge:number,bay:number,row:number){
  // One common finish per vertical stack, different occupancy at each floor.
  const stack=(seed^Math.imul(edge+173,0x1437291)^Math.imul(bay+79,0x74a4235))>>>0;
  let h=stack^Math.imul(row+131,0x31a1603);
  h=Math.imul(h^(h>>>16),0x45d9f3b);
  const variant=(h^(h>>>16))>>>0,choice=variant%100;
  const kind=choice<21?'open':choice<37?'half':choice<46?'closed':
    choice<66?'roller':choice<82?'shade':'bare';
  return {kind,variant,colour:stack%3,flowers:((variant>>>12)%100)<38} as const;
}
type Plan=ReturnType<typeof westBayPlan>;

// All positions are relative to the original glazing centre. The existing
// centre bar ends at .255 m. The sill ends at .43 m. Nothing touches the AC.
export function dressWestWindow({face,quad,slats}:BayPanels,style:WestStyle,plan:Plan,freeSide:number){
  const {kind,variant,colour}=plan;
  const finish=westFinishes[style],paint=finish.lacquer[colour];
  if(kind==='roller'){
    const low=.46-.235*((variant>>>9)%6);
    face(-.719,.719,.756,.896,.287,paint);
    face(-.717,.717,.865,.893,.293,cream);
    slats(-.668,.668,low,.764,.27,variant%3?0xd8d2bf:0xacb3ae,.056);
    for(const s of [-1,1])face(s*.687-.022,s*.687+.022,low-.04,.778,.281,iron);
    face(-.696,.696,low-.03,low+.015,.29,paint);
  }else if(kind==='shade'){
    // Folded striped drop blind beneath an aluminium hood. The underside
    // remains visible from street level and the fabric clears the glazing.
    face(-.774,.774,.829,.917,.226,iron);
    const drop=.36+.12*((variant>>>4)%3);
    for(let i=0;i<9;i++){
      const l=(i-4.5)*.165,r=l+.165,c=i%2?cream:finish.shade;
      const a:P=[l,drop,.424],b:P=[r,drop,.424],p:P=[l,.873,.214],q:P=[r,.873,.214];
      quad(a,b,q,p,c);quad(b,a,p,q,c);
      face(l,r,drop-.121,drop,.425,c);
    }
    face(-.75,.75,drop-.13,drop-.113,.427,cream);
  }else if(kind!=='bare'){
    // One side folds back against masonry. The other tucks under the
    // lintel or shuts across one pane. Free side follows source winding.
    const leaf=(centre:number,depth:number)=>{
      face(centre-.314,centre+.314,-.779,.778,depth,paint);
      slats(centre-.255,centre+.255,-.706,.705,depth+.012,paint,.089);
      for(const y of [-.705,0,.705])face(centre-.259,centre+.259,y-.024,y+.021,depth+.017,paint);
      const hinge=centre+Math.sign(centre)*(depth>.2?.274:-.274);
      for(const y of [-.57,.57])face(hinge-.018,hinge+.018,y-.07,y+.07,depth+.024,iron);
      face(centre-.31,centre+.31,.759,.779,depth+.019,cream);
    };
    if(kind!=='closed')leaf(freeSide*1.069,.117);
    else leaf(freeSide*.329,.266);
    if(kind!=='open')leaf(-freeSide*.329,.266);
    face(-.747,.747,.783,.831,.252,paint);
  }
}

// A tapered window box with folded lips, side returns, leaves and blooms.
// One-sided leaves face the street. The balcony version mounts just inside
// the existing rail and is used only when the bay has no cloth or canopy.
export function dressPlanter({quad,face}:BayPanels,variant:number,balcony:boolean){
  const d=balcony?1.013:.415,base=balcony?.91:-.85;
  const mid=(variant%3-1)*(balcony?.28:.16);
  const terra=variant%2?0xa75938:0x92533a;
  const p=(a:number,y:number,z=0):P=>[mid+a,base+y,d+z];
  quad(p(-.284,0),p(.284,0),p(.33,.185),p(-.33,.185),terra);
  for(const side of [-1,1]){
    const a=.284*side,b=.33*side,near=side>0?0:-.124,far=side>0?-.124:0;
    quad(p(a,0,near),p(a,0,far),p(b,.185,far),p(b,.185,near),0x784936);
  }
  face(mid-.34,mid+.34,base+.15,base+.19,d+.006,0xca8357);
  face(mid-.313,mid+.313,base+.132,base+.15,d+.004,0x77402e);
  for(let i=0;i<8;i++){
    const x=i*.08-.28,lean=((variant>>>(2*i))%3-1)*.068;
    const height=.315+((variant>>>(i+5))%5)*.028;
    const green=[0x3c663b,0x67864a,0x345642][(variant+i)%3];
    quad(p(x-.018,.186,-.035),p(x+.048,.257,-.028),
      p(x+lean,height,-.069),p(x-.06,.286,-.058),green);
    if(i%2===0){
      const c=variant%3===0?0xffc163:variant%3===1?0xcb352c:0xe07076;
      face(mid+x+lean-.036,mid+x+lean+.036,base+height-.061,base+height,d-.024,c);
      face(mid+x+lean-.017,mid+x+lean+.016,base+height-.045,base+height+.018,d-.018,0xffdec0);
    }
  }
}
