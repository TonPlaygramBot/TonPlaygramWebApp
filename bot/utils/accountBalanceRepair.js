/** Reconcile an account's derived wallet balance without persisting a stale
 * Mongoose User document. A single Mongo write is allowed only if persisted
 * balance and the currently stored ledger still justify the exact repair. */
export async function resolveAccountReadSnapshot({initial,resolveBalance,atomicRepair,reload,canRead,onError=()=>{}}) {
 let user=initial;
 for(let attempt=0;attempt<3;attempt++){
  if(!user||!canRead(user))return null;
  const ledgerWasArray=Array.isArray(user.transactions);
  const balance=resolveBalance(user);
  const observed=user.balance;
  if(!Number.isFinite(observed)||!Number.isFinite(balance)||balance<=observed||!ledgerWasArray)
    return {user,balance};
  try{
   const result=await atomicRepair(user,observed,balance);
   if(result.modifiedCount===1)return {user,balance};
   const refreshed=await reload();
   if(!refreshed||!canRead(refreshed))return null;
   user=refreshed;
  }catch(error){
   onError(error);
   return {user,balance};
  }
 }
 return {user,balance:resolveBalance(user)};
}

export function accountBalanceRepairFilter(user,observed,balance){
 // Aggregation $sum ignores nonnumeric entries just like the JS resolver.
 // Only a literal array may be used as proof for a persisted repair; legacy
 // strings retain their displayed value but cannot trigger a write from a read.
 // CAS on old scalar and the current DB-side sum protects even against writers
 // which do not update timestamps, version fields or other document metadata.
 return {_id:user._id,accountId:user.accountId,telegramId:user.telegramId??null,googleId:user.googleId??null,balance:observed,$expr:{$cond:[
  {$isArray:'$transactions'},
  {$eq:[{$sum:{$map:{input:'$transactions',as:'entry',in:'$$entry.amount'}}},balance]},
  false
 ]}};
}
