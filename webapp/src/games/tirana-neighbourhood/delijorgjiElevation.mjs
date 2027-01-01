// Independently matched exterior data: architect's published plan and aerial
// photo, not a surveyed elevation. No source image enters the game.
// See docs/tirana-delijorgji-height-review.md and facade follow-up.
import {REVIEWED_BUILDING_HEIGHTS} from '../tirana-city-source/reviewedBuildingHeights.mjs';

const observed=Object.freeze({
 '1184315630':Object.freeze([3,4]),
 '1184315631':Object.freeze([0,2])
});
const exteriorTags=['height','building:levels','building:part','building:min_level','min_height','roof:height','roof:levels','roof:shape','building:material','building:colour','building:color','facade:material','facade:colour','facade:color','construction'];
const none=Object.freeze([]);
export function delijorgjiObservedEdges(b){
 const edges=observed[b?.id];if(!edges)return none;
 const source=REVIEWED_BUILDING_HEIGHTS[b.id];
 if(!source||b.h!==28.8||b.originalHeight!==3.2||b.visualLevels!==9||
    b.visualHeightSource!==source.photo||b.heightSource!=='unknown'||b.levels!=null||
    b.tags?.building!=='apartments'||b.reviewedWall!=null||b.reviewedElevation!=null||
    b.part||b.minHeight>0||b.roofHeight!=null||b.roofShape!=null||b.holes?.length||b.polygons?.length||
    b.sourceBuildingId||b.special||b.siteUnderConstruction||!b.neighbourhood||
    exteriorTags.some(k=>b.tags?.[k]!=null)||
    b.p?.length!==source.vertices||b.p.some(([x,z],i)=>Math.round(x*100)!==source.cm[i*2]||Math.round(z*100)!==source.cm[i*2+1]))return none;
 return edges;
}

export function delijorgjiElevation(b,edge,rows,covered=-Infinity){
 const parts=[],edgeIndex=b.p?.indexOf(edge.a)??-1;
 if(!delijorgjiObservedEdges(b).includes(edgeIndex)||rows.length!==9||
    !Number.isFinite(edge.length)||edge.length<5||covered>=6.4-.02)return parts;
 const a=b.p[edgeIndex],end=b.p[(edgeIndex+1)%b.p.length];
 if(Math.abs(Math.hypot(end[0]-a[0],end[1]-a[1])-edge.length)>.000001)return parts;
 const length=edge.length,pitch=b.h/9,low=2*pitch+.04,top=b.h-.06;
 // These colours are art-direction readings of the published exterior, not
 // sampled material textures or an assertion of actual coating composition.
 const clay=0xcf612a,pale=0xf0eee6,shadow=0x363a3b,frame=0xcfcfc9,glazed=0x455b64;
 const add=(u,y,z,w,h,d,color,role,row=-1,bay)=>parts.push({u,y,z,w,h,d,color,role,row,...(bay?{bay}:{})});
 const band=(y,z,h,d,color,role,row=-1)=>add(length/2,y,z,length-.04,h,d,color,role,row);
 const glassCode=(u,row)=>96+((Number(b.id)+edgeIndex*17+Math.round(u*31)+row*13)&31);
 const glass=(u,y,z,w,h,row)=>add(u,y,z,w,h,.055,glazed,'glass',row,glassCode(u,row));
 // Continuous near-wall backing hides only the old upper silhouette panes.
 // Its front is .15 m; no decoration below the two unreviewed service levels.
 band((low+top)/2,.09,top-low,.12,b.id==='1184315630'?clay:shadow,'backing');
 if(b.id==='1184315630'){
  // Two contiguous straight riverside segments. Broad white horizontal
  // slab/rail ribbons, deep shadow/recess, warm piers. Do not change the
  // unobserved angled return or imply an exact flat/window plan.
  const marginStart=edgeIndex===4?1.14:.48,marginEnd=edgeIndex===3?1.14:.48;
  const cols=edgeIndex===3?3:2,span=(length-marginStart-marginEnd)/cols;
  for(let i=2;i<9;i++){
   const bottom=i*pitch;
   band(bottom+.14,.32,.18,.51,pale,'ribbon-slab',i);
   band(bottom+.54,.59,.66,.10,pale,'ribbon-fascia',i);
   band(Math.min(top-.13,bottom+3.02),.36,.24,.31,pale,'ribbon-upper',i);
   for(let j=0;j<cols;j++){
    const u=marginStart+(j+.5)*span,w=span-.26;
    add(u,bottom+1.86,.185,w,1.94,.10,shadow,'recess',i);
    // The photographed elevation alternates open dark strips and broad
    // opaque pale balcony sections. This restrained repeating arrangement
    // is an approximation, not a claim about individual apartments.
    const side=(i+edgeIndex+j)%2===0?1:-1;
    const opaque=(i+edgeIndex+j*2)%4===0?(w-.26)*.32:0;
    const width=w-.26-opaque-(opaque ? .045 : 0),center=u-side*opaque/2;
    if(opaque)add(u+side*(w-.26-opaque)/2,bottom+1.86,.295,opaque,1.55,.105,pale,'opaque-balcony',i);
    glass(center,bottom+1.86,.27,width,1.55,i);
    // Two slim divisions, merged in the existing material batch.
    for(const sign of [-1,1])add(center+sign*width/6,bottom+1.86,.318,.055,1.58,.08,frame,'mullion',i);
   }
  }
  return parts;
 }
 // Perpendicular stepped end: 2 bays on the long observed edge and 1 on
 // the shorter. Frame the three visible stacked, projecting glazed banks.
 const count=edgeIndex===0?2:1,margin=.38,span=(length-2*margin)/count;
 for(let j=0;j<count;j++){
  const u=margin+(j+.5)*span,w=span-.42;
  // The three vertical bay masses stop under the existing roof.
  add(u,(low+top)/2,.365,w,top-low,.41,shadow,'vertical-bay');
  for(const sign of [-1,1])
   add(u+sign*(w/2-.14),(low+top)/2,.56,.28,top-low,.44,pale,'vertical-jamb');
  for(let i=2;i<9;i++){
   const bottom=i*pitch;
   add(u,bottom+.14,.56,w,.18,.44,pale,'bay-floor',i);
   glass(u,bottom+1.65,.605,w-.48,2.38,i);
   for(const sign of [-1,0,1])add(u+sign*(w-.48)/4,bottom+1.65,.66,.065,2.39,.065,frame,'bay-mullion',i);
  }
  add(u,top-.10,.56,w,.18,.44,pale,'bay-cap');
 }
 return parts;
}
