import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const ellipse=(detail:number,xyz:readonly number[],scale:readonly number[],twist:number,hex:number)=>{
 const geo=new T.IcosahedronGeometry(1,detail);
 geo.scale(scale[0],scale[1],scale[2]);geo.rotateY(twist);geo.translate(xyz[0],xyz[1],xyz[2]);
 // Bake subtle distinct lobe colors; standard lighting still handles time/weather.
 const c=new T.Color(hex),colors=new Float32Array(geo.attributes.position.count*3);
 for(let i=0;i<colors.length;i+=3){colors[i]=c.r;colors[i+1]=c.g;colors[i+2]=c.b;}
 geo.setAttribute('color',new T.BufferAttribute(colors,3));
 return geo;
};

/** Opaque volume with broad, readable facets. Coordinates are normalized to
 * the surveyed tree height and crown diameter; no footprint or collision changes. */
export function illustratedCrown(shape:string,nearest:boolean){
 const column=shape==='column',umbrella=shape==='umbrella',garden=shape==='garden';
 const center=column?.65:umbrella?.72:garden?.60:.67;
 const width=column?.21:umbrella?.35:garden?.34:.30;
 const depth=column?.28:umbrella?.23:garden?.21:.26;
 const colors=[0x527c30,0x648e35,0x739a43,0x4f7530,0x60883a,0x7e9e4a];
 const num=nearest?6:4;
 const parts=[ellipse(nearest?1:0,[0,center+depth*.26,0],[width*.92,depth*.85,width*.86],.26,colors[1])];
 for(let i=0;i<num;i++){
   const a=i*Math.PI*2/num+.2;
   const r=width*(i%2===0?.69:.56);
   const y=center+(i%3-1)*depth*.44;
   parts.push(ellipse(nearest?1:0,[Math.cos(a)*r,y,Math.sin(a)*r*.9],
     [width*.72,depth*(i%2===0?.7:.65),width*.65],a*.72,colors[i]));
 }
 if(nearest)parts.push(ellipse(1,[-width*.14,center+depth*(umbrella?.54:.72),width*.11],
   [width*.6,depth*.57,width*.63],.82,colors[5]));
 const result=mergeGeometries(parts)!;
 for(const part of parts)part.dispose();
 result.computeBoundingBox();
 return result;
}
