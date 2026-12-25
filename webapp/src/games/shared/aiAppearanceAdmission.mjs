// Narrow one-source cosmetic admission contract. No model is loaded here.
// A court can claim exactly once. Another court can claim only after the host
// confirms its previous renderer's actual teardown. Do not call retire merely
// because a match restarts or its render is temporarily hidden.
export function createAiAppearanceAdmission(){
 const used=new WeakSet();
 let active;
 return Object.freeze({
  claim({matchKey,assignment,scene,ready=false,allowed=false,playerAttempted=false}){
    if(!scene||typeof scene!=='object'||assignment?.matchKey!==matchKey||assignment.status!=='assigned'||
      assignment.seats?.length!==1||!ready||!allowed||playerAttempted||used.has(scene)||active)return undefined;
    used.add(scene);
    const ticket=Object.freeze({matchKey,id:assignment.seats[0].id,identity:assignment.seats[0].identity});
    active={scene,ticket,status:'pending'};
    return ticket;
  },
  settle(scene,ticket,installed){
    if(active?.scene!==scene||active.ticket!==ticket||active.status!=='pending')return false;
    active.status=installed?'installed':'failed';return true;
  },
  retire(scene,teardownVerified){
    if(active?.scene!==scene||teardownVerified!==true)return false;
    active=undefined;return true;
  },
  status(scene){return active?.scene===scene?active.status:used.has(scene)?'retired':'unused';}
 });
}
