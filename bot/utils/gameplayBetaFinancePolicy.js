// Explicit, reversible restriction for a dedicated gameplay-beta deployment.
// The normal application remains unchanged unless this flag is exactly "true".
const POST_BLOCKED = new Set([
 '/api/store/purchase','/api/store/purchase-v2',
 '/api/account/send','/api/account/gift','/api/account/store-purchase',
 '/api/account/convert-gifts','/api/account/deposit',
 // Despite their names, these compatibility readers can persist reconciliation.
 '/api/account/balance','/api/account/info',
 '/api/wallet/send','/api/wallet/deposit','/api/wallet/reset',
 '/api/wallet/balance','/api/wallet/transactions',
 '/api/wallet/withdraw','/api/wallet/claim-external',
 '/api/profile/updatebalance','/api/profile/addtransaction',
 '/api/matchmaking/reserve','/api/matchmaking/release','/api/matchmaking/settle',
 '/api/airdrop/grant','/api/airdrop/grant-all','/api/referral/claim'
]);
const READ_BLOCKED=new Set(['/api/wallet/deposit-address']);
const CHECKOUT='/api/store/tirana-streets/checkout';

export function restrictedGameplayBetaFinanceRequest(method,path){
 if(typeof path!=='string')return false;
 const normalized=path.toLowerCase().replace(/\/+$/,'');
 // Block all request methods for the draft purchase family if independently mounted.
 if(normalized===CHECKOUT||normalized.startsWith(CHECKOUT+'/'))return true;
 if(method==='POST')return POST_BLOCKED.has(normalized);
 // Express HEAD may invoke the corresponding GET.
 if(method==='GET'||method==='HEAD')return READ_BLOCKED.has(normalized);
 return false;
}

export function createGameplayBetaFinanceGate(env=process.env){
 const enabled=env.TONPLAYGRAM_GAMEPLAY_BETA_FINANCE_GUARD==='true';
 return (req,res,next)=>{
  // Mounted at root, before account, wallet, storefront or reward routers, so
  // req.path includes the entire API prefix and omits the query string.
  if(!enabled||!restrictedGameplayBetaFinanceRequest(req.method,req.path))return next();
  res.set('Cache-Control','no-store');
  return res.status(403).json({
   code:'gameplay_beta_finance_off',
   error:'Purchases, transfers, and other wallet changes are unavailable in the gameplay beta.'
  });
 };
}
