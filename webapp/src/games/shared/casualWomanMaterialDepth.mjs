// Female receipt 7540d6ed has an erroneous BLEND flag on every material.
// Only these five material names were verified against exact embedded alpha
// texels. Fully opaque body/shirt/shoes and binary eye/teeth masks write depth;
// true hair/brow/lash blending and all texture objects stay unchanged.
const FEMALE_OPAQUE=new Set(['Human.body','Human.female_casualsuit02','Human.shoes02']);
const FEMALE_MASK=new Set(['Human.low-poly','Human.teeth_base']);
const FEMALE_BLEND=new Set(['Human.eyebrow001','Human.eyelashes01','Human.ponytail01']);
export function correctCasualWomanDepth(model) {
  const materials=new Map();
  model.traverse(o=>{
    if(!o.isMesh)return;
    for(const m of Array.isArray(o.material)?o.material:[o.material]){
      if(!m)return;
      if(!materials.has(m.name)) materials.set(m.name,new Set());
      materials.get(m.name).add(m);
    }
  });
  const names=[...FEMALE_OPAQUE,...FEMALE_MASK,...FEMALE_BLEND];
  if(materials.size!==names.length || !names.every(name=>materials.get(name)?.size===1))return false;
  const select=name=>[...materials.get(name)][0];
  if(!names.every(name=>select(name).transparent===true&&select(name).map))return false;
  for(const name of [...FEMALE_OPAQUE,...FEMALE_MASK]){
    const m=select(name);
    m.transparent=false;m.depthWrite=true;m.alphaTest=FEMALE_MASK.has(name) ? .5 : 0;m.needsUpdate=true;
  }
  return true;
}
