import {LANA_VERGE,LANA_TRUNK_LEVELS} from './lanaBankData.mjs';

const roots=new Map(LANA_TRUNK_LEVELS);
export function seatBankTrees(trees){
  const out=[];
  for(const tree of trees){
    const baseOffset=roots.get(tree.id);
    if(baseOffset!==null)out.push(baseOffset===undefined?tree:{...tree,baseOffset});
  }
  return out;
}

export const LANA_TREES=LANA_VERGE.filter(([k])=>k==='tree').map(([,x,z,,id],i)=>{
  const seed=(i*797+831)%4831;
  return {id:id||'lana-verge/'+i,x,z,seed,baseOffset:-.065,shape:seed%3?'upright':'umbrella',height:7.6+seed%8*.52,
    crown:4.56+seed%5*.41,zone:'lana-verge',accuracy:id?'mapped':'inferred bank planting',speciesAccuracy:'generic-canopy'};
});
