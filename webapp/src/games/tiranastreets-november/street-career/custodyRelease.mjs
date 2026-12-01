export const CUSTODY_NIGHT_CLIP='/assets/tirana-streets/cinematics/turi-custody-release.mp4';
export const CUSTODY_DAY_CLIP='/assets/tirana-streets/cinematics/turi-custody-release-day.mp4';
// Match the exact rendered atmosphere's transition from predominantly daylight to night.
export const custodyClipAt=(night)=>night>=.5?CUSTODY_NIGHT_CLIP:CUSTODY_DAY_CLIP;
export const CUSTODY_LIMIT=42000;

// IDs are unique for this runtime and never saved. Late video events cannot release a later arrest.
export function createCustodyRelease(setTimer,clearTimer,after,now=Date.now) {
  let sequence=0, pending=null;
  const gate={
    get id(){return pending?.id??null;},
    begin(release){
      if(pending)return false;
      const id=++sequence;
      pending={id,release,deadline:now()+CUSTODY_LIMIT,timer:setTimer(()=>gate.finish(id),CUSTODY_LIMIT)};
      return true;
    },
    checkDeadline(){
      if(pending&&now()>=pending.deadline)gate.finish(pending.id);
    },
    finish(id,resume=true){
      if(!pending||pending.id!==id)return false;
      const hold=pending;
      pending=null;
      clearTimer(hold.timer);
      hold.release();
      after(resume);
      return true;
    }
  };
  return gate;
}
