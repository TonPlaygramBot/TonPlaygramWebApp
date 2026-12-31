// Pre-export scanner geometry integrity. Pure validation: no mutation, GPU, photos or Three dependency.
const axes=['getX','getY','getZ','getW']
function checkAttribute(attr,size,count,label){
 if(!attr||!Number.isSafeInteger(attr.count)||attr.count<1||attr.itemSize!==size||(count!==undefined&&attr.count!==count))
  throw Error('Invalid scanned head '+label+' layout.')
 for(let c=0;c<size;c++){
  const get=attr[axes[c]]
  if(typeof get!=='function')throw Error('Invalid scanned head '+label+' layout.')
  for(let i=0;i<attr.count;i++)if(!Number.isFinite(get.call(attr,i)))throw Error('Invalid scanned head '+label+' values.')
 }
}
export function assertHeadGeometryIntegrity(geometry){
 const pos=geometry?.getAttribute?.('position')
 checkAttribute(pos,3,undefined,'position')
 for(const [name,size] of [['normal',3],['uv',2],['uv1',2],['tangent',4]]){
  const attr=geometry.getAttribute(name)
  if(attr)checkAttribute(attr,size,pos.count,name)
 }
 const index=geometry.getIndex?.()
 if(index){
  if(index.itemSize!==1||!Number.isSafeInteger(index.count)||index.count<3||index.count%3!==0||typeof index.getX!=='function')
   throw Error('Invalid scanned head triangle index layout.')
  for(let i=0;i<index.count;i++){
   const v=index.getX(i)
   if(!Number.isSafeInteger(v)||v<0||v>=pos.count)throw Error('Invalid scanned head triangle index values.')
  }
 }else if(pos.count%3!==0)throw Error('Invalid scanned head triangle layout.')
 for(const [name,attributes] of Object.entries(geometry.morphAttributes??{})){
  const size=name==='uv'||name==='uv1'?2:name==='tangent'?4:3
  if(!Array.isArray(attributes))throw Error('Invalid scanned head morph layout.')
  for(const attr of attributes)checkAttribute(attr,size,pos.count,'morph '+name)
 }
}
