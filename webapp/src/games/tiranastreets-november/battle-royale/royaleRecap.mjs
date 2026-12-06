export function royaleRecap(round){
 if(!round)return null;
 const {winnerId,playerEliminated,result}=round;
 const duo=round.mode==='duo',count=duo?round.opponentsRemaining:round.remaining;
 const survivors=Number.isInteger(count)&&count>=0?count:null;
 const placement=winnerId==='local'?1:!duo&&playerEliminated&&survivors>0?survivors+1:null;
 const seconds=Number.isFinite(round.elapsed)?Math.max(0,Math.floor(round.elapsed)):0;
 return {
  title:winnerId==='local'?'Victory':playerEliminated?'Eliminated':result||'Match complete',
  cause:playerEliminated?(round.playerExit==='zone'?'Caught outside the safe zone':round.playerExit==='rival'?'Eliminated by a rival':null):null,
  placement,
  survivors:playerEliminated?survivors:null,
  time:Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
 };
}
