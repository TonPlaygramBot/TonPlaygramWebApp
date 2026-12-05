// Dedicated local gameplay beta only. A transport-level decision prevents
// dispatch to any Socket.IO or Colyseus game handler, including new families.
export function gameplayBetaLocalOnlyRealtime(env=process.env){
 const localOnly=env.TONPLAYGRAM_GAMEPLAY_BETA_FINANCE_GUARD==='true';
 return {
  localOnly,
  socketOptions:localOnly?{allowRequest:(_request,done)=>done('gameplay_beta_local_only',false)}:{}
 };
}
export function denyGameplayBetaRealtimeHttp(_req,res){
 res.set('Cache-Control','no-store');
 return res.status(403).json({code:'gameplay_beta_local_only',error:'This gameplay beta runs local matches only.'});
}
