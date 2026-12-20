import {cityFacadeCharacter} from '../tirana-neighbourhood/districtFacadeCharacter.mjs';
import {regionalWindowBayDimensions} from '../tirana-neighbourhood/wallWindows.mjs';

const protectedTags=['name','shop','office','craft','brand','tourism','amenity','historic','religion',
 'construction','building:part','building:min_level','building:material','building:colour','military',
 'government','diplomatic','healthcare','leisure','man_made','industrial','power','ruins','sport'];

// The opening is an actual vertex splitting a straight wall. Both adjacent
// spans must still match the source. A different corner or floor is unsafe.
export function fitEntrance(b,edges,reference) {
 if(!reference || !b.neighbourhood || b.eastern || b.special || b.name || b.sourceBuildingId ||
    b.minHeight || b.part || b.reviewedWall!=null || b.holes?.length || b.h<3 ||
    !b.tags || b.tags.building!==reference[2] || protectedTags.some(k=>b.tags[k]))return;
 const [,slot,,ax,az,x,z,bx,bz]=reference;
 const p=b.p[slot],n=b.p.length;
 if(!p||p[0]!==x||p[1]!==z||n!==edges.length)return;
 const left=edges[(slot+n-1)%n],right=edges[slot];
 if(left.a[0]!==ax||left.a[1]!==az||right.b[0]!==bx||right.b[1]!==bz||
    left.nx*right.nx+left.nz*right.nz<.9998)return;
 // A bay is 2.75 m wide with its canopy. Keep the trim clear of both the
 // close glass and the narrow, paint-only ground windows on the shell.
 const style=cityFacadeCharacter(b);
 let half=1.375;
 for(const {length} of [left,right]){
  const {columns,glassWidth}=regionalWindowBayDimensions(length,style);
  const gap=columns?(length/columns-glassWidth)*.5:length>=2.6&&
    (b.tags.building!=='yes'||b.h>=6)?(length-1.08)*.5:length;
  half=Math.min(half,gap-.12);
 }
 if(half<.92)return;
 return {x,z,yaw:Math.atan2(left.nx+right.nx,left.nz+right.nz),scaleX:half/1.375};
}
