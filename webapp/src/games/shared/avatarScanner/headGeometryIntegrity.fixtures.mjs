// Synthetic neutral mesh only; no game assets or personal source files.
export function runHeadGeometryIntegrityTests(assertHeadGeometryIntegrity){
 const attr=(data,itemSize)=>({itemSize,count:data.length/itemSize,getX(i){return data[i*itemSize]},getY(i){return data[i*itemSize+1]},getZ(i){return data[i*itemSize+2]},getW(i){return data[i*itemSize+3]}})
 const geo=(overrides={},index=attr([0,1,2],1),morphAttributes={})=>{
  const attrs={position:attr([0,0,0,1,0,0,0,1,0],3),uv:attr([0,0,1,0,0,1],2),normal:attr([0,0,1,0,0,1,0,0,1],3),...overrides}
  return {getAttribute:n=>attrs[n],getIndex:()=>index,morphAttributes}
 }
 const cases=[
  ['valid triangle',geo(),null],
  ['untextured nonindexed triangle',geo({uv:undefined},null),null],
  ['finite wrapped UV allowed',geo({uv:attr([-1,0,2,0,0,1],2)}),null],
  ['NaN position',geo({position:attr([0,0,NaN,1,0,0,0,1,0],3)}),/position values/],
  ['mismatched UV count',geo({uv:attr([0,0,1,0],2)}),/uv layout/],
  ['infinite UV',geo({uv:attr([0,0,Infinity,0,0,1],2)}),/uv values/],
  ['nonfinite normal',geo({normal:attr([0,0,NaN,0,0,1,0,0,1],3)}),/normal values/],
  ['out-of-range index',geo({},attr([0,1,3],1)),/index values/],
  ['fractional index',geo({},attr([0,1,1.5],1)),/index values/],
  ['partial triangle',geo({},attr([0,1],1)),/index layout/],
  ['valid morph',geo({},attr([0,1,2],1),{position:[attr([0,0,0,0,.1,0,0,0,0],3)]}),null],
  ['invalid morph count',geo({},attr([0,1,2],1),{position:[attr([0,0,0],3)]}),/morph position layout/],
  ['invalid morph values',geo({},attr([0,1,2],1),{position:[attr([0,0,0,0,Infinity,0,0,0,0],3)]}),/morph position values/]
 ]
 return cases.map(([name,geometry,expected])=>{
  let error
  try{assertHeadGeometryIntegrity(geometry)}catch(e){error=e}
  if(expected?!error||!expected.test(error.message):error)throw Error(name+': '+(error?.message??'expected rejection'))
  return name
 })
}
