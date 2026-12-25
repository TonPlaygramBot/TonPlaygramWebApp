// Authenticate the current, signed session without rewriting match or wallet IDs.
// Only the server's verified canonical account ID is authoritative.
export function currentProofMatches(a,b) {
  return Boolean(a && b && String(a.initData || '') === String(b.initData || '') &&
    String(a.googleIdToken || '') === String(b.googleIdToken || ''));
}

export function verifyBilliardsCallIdentity({socket, matchAccountId, readProof, signal, timeoutMs=6000}) {
  const accountId=String(matchAccountId || '').trim();
  if (!accountId) return Promise.reject(new Error('This match has no account identity. Keep playing or reopen it from the lobby after signing in.'));
  const original=readProof();
  const proof={...(original?.initData?{initData:original.initData}:{}),...(original?.googleIdToken?{googleIdToken:original.googleIdToken}:{})};
  if (!proof.initData && !proof.googleIdToken) return Promise.reject(new Error('Sign in again with Telegram or Google, then close and retry the call.'));
  if (!socket.connected) return Promise.reject(new Error('Game connection unavailable. Wait for the game to reconnect, then close and retry the call.'));
  if (signal?.aborted) return Promise.reject(new Error('Call cancelled.'));
  return new Promise((resolve,reject)=>{
    let finished=false;
    let timer;
    const finish=(error,value)=>{
      if(finished)return;
      finished=true;
      clearTimeout(timer);
      socket.off('disconnect',disconnect);
      signal?.removeEventListener('abort',abort);
      if(error)reject(error);else resolve(value);
    };
    const abort=()=>finish(new Error('Call cancelled.'));
    const disconnect=()=>finish(new Error('Game connection lost. Close and retry the call.'));
    socket.on('disconnect',disconnect);
    signal?.addEventListener('abort',abort,{once:true});
    timer=setTimeout(()=>finish(new Error('Account verification timed out. Close and retry the call.')),timeoutMs);
    try {
      socket.emit('social:authenticate',proof,ack=>{
        if(finished)return;
        if (!socket.connected || !currentProofMatches(proof,readProof())) {
          finish(new Error('Your sign-in changed. Close and retry the call.'));return;
        }
        if(!ack?.success || typeof ack.accountId!=='string' || !ack.accountId.trim()) {
          finish(new Error('Sign in again with Telegram or Google, then close and retry the call.'));return;
        }
        if(ack.accountId!==accountId) {
          finish(new Error('This match uses a different account. Your game can continue; close the call and rejoin from the lobby after signing in.'));return;
        }
        finish(null,proof);
      });
    } catch {
      finish(new Error('Unable to verify the account. Close and retry the call.'));
    }
  });
}
