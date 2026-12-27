// The shell, streamed glass and nearby 3D frames share local storey
// positions. The tag specifies a count, not a surveyed window pattern.
export function mappedStoreys(b){
 const low=Math.max(0,b.minHeight||0),height=b.h-low;
 const levels=Number(b.reviewedRangeRows??b.tags?.['building:levels']??b.visualLevels),minimum=Number(b.tags?.['building:min_level']||0);
 const count=Number.isInteger(levels)&&levels>minimum&&levels<=100?levels-minimum:0;
 if(count&&height/count>=1.8&&height/count<=7){
  const storey=height/count;return Array.from({length:count},(_,i)=>({y:low+(i+.52)*storey,height:Math.min(1.65,storey*.55)}));
 }
 return null;
}
