/** The lens uses repeated centre vertices to keep each authored wedge's
 * normal accumulation and vertex identity. On ring zero, b and c have
 * identical positions; omit only that zero-area face, preserving all
 * nondegenerate faces, winding, vertex positions and colours. */
export function irisVisorLensIndices(steps,rings){
 const indices=[];
 for(let i=0;i<rings;i++)for(let k=0;k<steps;k++){
  const j=(k+1)%steps,b=i*steps+k,c=i*steps+j,d=b+steps,e=c+steps;
  if(i>0)indices.push(b,c,d);
  indices.push(c,e,d);
 }
 return indices;
}
