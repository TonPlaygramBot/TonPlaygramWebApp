// Do not eagerly import developer profile receipts or default Turi. The existing
// detail loader has verified the exact decoded GLB source before this call.
const CITIZEN_ID='neutral-detail-male-v1';
const CITIZEN_SHA='ab894360132bf7eccfec4b2471242a8080cf91b14e0ec1bbcdbe542751061dc0';
export async function loadTennisMappedRig(model,verifiedProfile){
 if(verifiedProfile?.id!==CITIZEN_ID||verifiedProfile?.sha256!==CITIZEN_SHA)return undefined;
 let timer;
 try{
  const modules=await Promise.race([Promise.all([
   import('../shared/humanRuntimeRig.mjs'),
   import('../shared/humanRigProfiles/neutral-detail-male-ab894360.rig.json')
  ]),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),2500);})]);
  if(!modules)return undefined;
  const [{bindVerifiedHumanRig},{default:manifest}]=modules;
  return bindVerifiedHumanRig(model,manifest,CITIZEN_SHA);
 }catch{
  // The actor already passed the established detailed appearance pipeline.
  // An optional rig receipt is not permission to break that proven fallback.
  return undefined;
 }finally{clearTimeout(timer);}
}

