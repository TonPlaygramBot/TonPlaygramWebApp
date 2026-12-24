// Exterior art pass for the existing named Torre Drin shell. The building
// operator's public photos show warm masonry and separated upper glazing.
// This is an original, generic rhythm fitted to the game's retained outline;
// it does not reproduce an actual elevation, access point or floor plan.
export function isTorreDrinExterior(b){
 return String(b.id)==='470177360'&&b.name==='Torre Drin'&&b.h===48&&b.p?.length===41&&
  !b.neighbourhood&&!b.part&&!b.special&&!b.minHeight&&!b.holes?.length;
}
const upper=(b,y)=>y>b.h*.48;
// The existing city shell vertex-color attribute is normalized bytes.
// Tint only opaque vertical walls. Retain roof/cap colors and all geometry.
export function tintTorreDrinWalls(b,geometry){
 if(!isTorreDrinExterior(b))return false;
 const color=geometry.getAttribute('color'),normal=geometry.getAttribute('normal');
 if(!color||!normal||color.itemSize!==3||color.count!==normal.count||!color.normalized||!(color.array instanceof Uint8Array))return false;
 for(let i=0;i<color.count;i++){
  if(Math.abs(normal.getY(i))>.5)continue;
  color.array[i*3]=Math.round(color.array[i*3]*.99);
  color.array[i*3+1]=Math.round(color.array[i*3+1]*.82);
  color.array[i*3+2]=Math.round(color.array[i*3+2]*.65);
 }
 color.needsUpdate=true;
 return true;
}
// The host supplies its own Three namespace and existing generic upper-row
// centres. Keep every lower ribbon centre exactly; only upper ribbons become
// short, opaque-backed visual panes in the same existing glass batch.
export function torreDrinUpperPanes(T,b,edges,centres){
 if(!isTorreDrinExterior(b))return null;
 const high=centres.filter(y=>upper(b,y)),lowerCentres=centres.filter(y=>!upper(b,y));
 if(!high.length)return null;
 const positions=[],normals=[],uv=[],indices=[],codes=[];
 for(const edge of edges){
  if(edge.length<6||edge.length>120)continue;
  const columns=Math.max(1,Math.round(edge.length/3.5)),pitch=edge.length/columns;
  for(let row=0;row<high.length;row++)for(let j=0;j<columns;j++){
   // Generic artistic variation only, unrelated to real residents/floors.
   const width=Math.min((j+row)%3===0?1.65:1.22,pitch-.7);
   if(width<=.3)continue;
   const halfW=width/2,halfH=.79,y=high[row],u=(j+.5)*pitch;
   const x=edge.a[0]+edge.ux*u+edge.nx*.062,z=edge.a[1]+edge.uz*u+edge.nz*.062;
   const dx=edge.nz*halfW,dz=-edge.nx*halfW,i=positions.length/3;
   positions.push(x-dx,y+halfH,z-dz,x-dx,y-halfH,z-dz,x+dx,y+halfH,z+dz,x+dx,y-halfH,z+dz);
   for(let k=0;k<4;k++){normals.push(edge.nx,0,edge.nz);codes.push(0)}
   uv.push(0,1,0,0,1,1,1,0);indices.push(i,i+1,i+2,i+1,i+3,i+2);
  }
 }
 if(!indices.length)return null;
 const geometry=new T.BufferGeometry().setIndex(indices)
  .setAttribute('position',new T.Float32BufferAttribute(positions,3))
  .setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  .setAttribute('uv',new T.Uint8BufferAttribute(uv,2))
  .setAttribute('cityBay',new T.Uint8BufferAttribute(codes,1));
 return {geometry,lowerCentres};
}
