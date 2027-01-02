// The developer's actual gallery 8 and opposite gallery 4 confirm the
// blue seven-storey L-block's long courtyard face and short end. Only
// the observed three-blue / four-white floors on these exact edges are
// reviewed; the other wing follows a sloping site and is left untouched.
// Palette is an authored estimate from the two views, not sampled imagery.
// The existing height review and flat world datum remain authoritative.
const RING=[247760,21776,247281,23304,247152,23716,256673,20821,256499,16915,254879,17899,254879,19490];
const OBSERVED_EDGES=new Set([0,1,6]);
const BAND=Object.freeze({height:3*3.2,lower:0x2478d2,upper:0xe7e9eb});
export function kaimiBlueFacade(b){
 if(String(b.id)!=='1317373408'||b.h!==22.4||b.originalHeight!==3.2||b.visualLevels!==7||
    b.visualHeightSource!=='https://www.kaimi.kontakt.al/sites/default/files/fotogaleri/8-new.jpg'||
    !b.neighbourhood||b.eastern||b.special||b.part||b.sourceBuildingId||b.holes?.length||
    b.minHeight||b.roofHeight||b.roofShape||b.name||b.siteUnderConstruction||
    b.reviewedWall!=null||b.reviewedElevation!=null||b.reviewedCentralRelation||
    b.heightSource!=='unknown'||!b.tags||b.tags.building!=='apartments'||Object.keys(b.tags).length!==1||
    b.p?.length*2!==RING.length)return false;
 return b.p.every(([x,z],i)=>Number.isFinite(x)&&Number.isFinite(z)&&Math.round(x*100)===RING[i*2]&&Math.round(z*100)===RING[i*2+1]);
}
export function kaimiBlueBand(reviewed,edge){return reviewed&&OBSERVED_EDGES.has(edge)?BAND:null;}
