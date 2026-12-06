export function royaleRecap(round){
 if(!round)return null;
 const {winnerId,playerEliminated,result}=round;
 const survivors=Number.isInteger(round.remaining)&&round.remaining>=0?round.remaining:null;
 const placement=winnerId==='local'?1:playerEliminated&&survivors>0?survivors+1:null;
 const seconds=Number.isFinite(round.elapsed)?Math.max(0,Math.floor(round.elapsed)):0;
 return {
  title:winnerId==='local'?'Victory':playerEliminated?'Eliminated':result||'Match complete',
  placement,
  survivors:playerEliminated?survivors:null,
  time:Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
 };
}
