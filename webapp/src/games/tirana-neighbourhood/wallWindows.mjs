// Fallback silhouettes render these approximate bays without adding any meshes.
// Match the modeled LOD's floor spacing and edge column count; don't imply
// the number of real windows is known when the map only gives a footprint.
import {cityFacadeCharacter,districtFacadeCharacter} from './districtFacadeCharacter.mjs';

// A shell without conventional openings should not grow residential trim
// as the camera moves from the projected wall to either physical kit.
const noGenericWindows=new Set(['roof','ruins','bridge','shed','greenhouse','garage','construction']);
export function allRoof(b){
 const rise=Number(b.tags?.['roof:height']??b.roofHeight);
 return rise>0&&rise>=b.h-(b.minHeight||0);
}
export function allowsGenericOpenings(b){
 const t=b.tags;
 return !noGenericWindows.has(t?.building)&&!t?.construction&&!allRoof(b)&&
  t?.['building:levels']!=='0'&&t?.['building:material']!=='glass'&&
  t?.['building:material']!=='plastic_sheeting';
}

// Building parts without a parent type are common on stepped apartment blocks.
const residential = new Set(['residential','apartments','house','detached','terrace','semidetached_house','villa','dormitory']);
const commercial = new Set(['retail','commercial','office','hotel']);
export function civilianBuildingType(tags={}) {
 if(tags.building) return tags.building;
 const part=tags['building:part'];
 if(residential.has(part)||commercial.has(part)) return part;
 return part==='yes'&&Number(tags['building:levels'])>=2?'yes':'';
}
export function hasCivilianWindowBays(tags={}) {
 const type=civilianBuildingType(tags);
 return !(tags.construction||tags.historic||tags.military||tags.amenity)
   && (type==='yes'||residential.has(type)||commercial.has(type));
}

export const windowGlassWidth = (bayWidth, maxGlass=1.45) => Math.min(maxGlass, bayWidth - .8);
export function windowBayDimensions(width, character=null) {
 const columns=Math.min(24,Math.floor(width/(character?.pitch??4)));
 const glassWidth=columns?windowGlassWidth(width/columns,character?.maxGlass):0;
 return {columns,glassWidth};
}

/** Generic regional art must fit the old default number of merged close windows.
 * Older district-specific profiles keep their existing count and appearance. */
export function regionalWindowBayDimensions(width,character=null){
 const variant=windowBayDimensions(width,character);
 if(character?.halfHeight==null)return variant;
 const columns=Math.min(variant.columns,windowBayDimensions(width).columns);
 return {columns,glassWidth:columns?windowGlassWidth(width/columns,character.maxGlass):0};
}
export const regionalWindowHeight = (height,character) =>
 character?.halfHeight==null ? height : Math.min(height,character.halfHeight*2);

// Match the owner of each layout when no profile is supplied. Streamed
// neighbourhoods use city archetypes and the legacy district layout keeps
// its own defaults. The shell renderer passes its chosen profile. Upper-only queries
// describe the available physical bays unless the caller is painting the
// complete wall, which can also carry the narrow, paint-only opening.
export function wallWindowProjection(building, rows, width, character=building.neighbourhood?cityFacadeCharacter(building):districtFacadeCharacter(building),
 regional=false, paintNarrow=rows[0]?.y<3.2, forceBare=false) {
 if(!rows.length||building.special||!hasCivilianWindowBays(building.tags)) return null;
 const {columns:normalColumns,glassWidth:normalGlassWidth}=(regional?regionalWindowBayDimensions:windowBayDimensions)(width,character);
 const type=civilianBuildingType(building.tags);
 // Preserve existing modeled windows. Narrow faces get one painted bay only:
 // no extra mesh, no thin corner strips, and no inferred storefront windows.
 const narrow=regional&&paintNarrow&&!normalColumns&&width>=2.6&&
   (residential.has(type)||(type==='yes'&&(forceBare||building.h-(building.minHeight||0)>=6)));
 const columns=narrow?1:normalColumns;
 const glassWidth=narrow?windowGlassWidth(width,Math.min(1.08,character?.maxGlass??1.08)):normalGlassWidth;
 if(!columns) return null;
 const spacing=rows.length>1?rows[1].y-rows[0].y:Math.max(4, building.h+2);
 const bay = width / columns;
 // Store each fraction in a byte. Derive both from the close glass.
 const widthByte = Math.round(255 * glassWidth / bay);
 const heightByte = Math.round(255 * (regional?regionalWindowHeight(rows[0].height,character):rows[0].height) / spacing);
 return {columns, first:rows[0].y, spacing, max:rows.length, size:widthByte*256+heightByte};
}
export function windowVertex(projected, horizontal, elevation) {
 if(!projected) return [0,0,0,0];
 // Local wall U follows the source polygon edge even on diagonal roads.
 const pack = (value, scale) => Math.round(65535 * Math.max(0, Math.min(1, value/scale)));
 return [pack(horizontal*projected.columns, 24), pack((elevation-projected.first)/projected.spacing+2.5, 128), pack(projected.max, 128), projected.size];
}
