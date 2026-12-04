import {createHash} from 'node:crypto';

// Draft test-only shared purchase candidate; never attach to a production router.
const FIELDS = ['poolRoyalInventory','snookerRoyalInventory','airHockeyInventory'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const MAX_ATTEMPTS=4;
const TYPES = new Set(['poolroyale','snookerroyale','airhockey']);
const TOKEN = /^[A-Za-z0-9_-]{1,80}$/;
const reject=(status,error)=>({status,body:{error}});
const keyOf = ({slug,type,optionId})=>[slug,type,optionId].join(':');
const valid = item => TYPES.has(item?.slug)&&TOKEN.test(item?.type??'')&&!Object.hasOwn(Object.prototype,item.type)&&TOKEN.test(item?.optionId??'');
const priceValid = price => Number.isSafeInteger(price)&&price>0;
const enabled = ({env,db})=>env.NODE_ENV==='test' &&
  env.STOREFRONT_CAS_SANDBOX_ENABLED==='true' && db?.readyState===1 &&
  ['127.0.0.1','localhost','::1'].includes(db.host) &&
  /^test_storefront_cas_[a-z0-9_]{1,48}$/.test(db.name??'');
const priorPurchase = (tx,keys,expected)=>{
  if(!tx||tx.type!=='storefront'||tx.token!=='TPG'||tx.status!=='delivered'||tx.amount!==-expected||
     !Array.isArray(tx.items)||tx.items.length!==keys.length)return false;
  return tx.items.every((value,i)=>valid(value)&&keyOf(value)===keys[i]);
};
function conditions(account) {
  return Object.fromEntries(FIELDS.map(field=>[field,Object.hasOwn(account,field)
   && account[field]!==undefined ? {$exists:true,$eq:account[field]} : {$exists:false}]));
}

/** Only invoke with an account ID resolved by authenticated server code. This
 * candidate takes server catalogue entries, not raw client prices, and never
 * mutates the live router or enables fixture writes to a shared database. */
export async function purchaseSandboxStorefront({
  User, env=process.env, catalog, deliver, resolvedAccountId, requestId, items, expectedTPG, clock=()=>new Date()
}) {
  if(!enabled({env,db:User?.db}))return reject(503,'storefront_cas_sandbox_disabled');
  if(typeof resolvedAccountId!=='string'||!resolvedAccountId||typeof requestId!=='string'||!UUID.test(requestId)||
     !Array.isArray(items)||items.length<1||items.length>24||!items.every(valid)||!priceValid(expectedTPG))
    return reject(400,'invalid_checkout');
  const keys=items.map(keyOf).sort();
  if(new Set(keys).size!==keys.length)return reject(400,'invalid_checkout');
  const transactionId='storefront-cas:'+createHash('sha256').update(JSON.stringify([resolvedAccountId,requestId])).digest('hex');
  for(let attempt=0;attempt<MAX_ATTEMPTS;attempt++){
    if(!enabled({env,db:User.db})) return reject(503,'storefront_cas_sandbox_disabled');
    const account=await User.findOne({accountId:resolvedAccountId}).lean();
    if(!account||account._id==null||account.isBanned)return reject(404,'account_unavailable');
    if(!Array.isArray(account.transactions)||!Number.isSafeInteger(account.balance)||account.balance<0)
      return reject(409,'wallet_reconciliation_required');
    const previous=account.transactions.find(row=>row.transactionId===transactionId);
    if(previous){
      if(!priorPurchase(previous,keys,expectedTPG))return reject(409,'request_conflict');
      return {status:200,body:{balance:account.balance,transactionId,replayed:true}};
    }

    const lines=keys.map(key=>catalog.get(key));
    if(lines.some((line,i)=>!valid(line)||keyOf(line)!==keys[i]||!priceValid(line.price)))
      return reject(409,'item_unavailable');
    const price=lines.reduce((total,line)=>total+line.price,0);
    if(!priceValid(price)||price!==expectedTPG)return reject(409,'checkout_price_changed');
    const ledgerTotal=account.transactions.reduce((total,row)=>total+(Number.isFinite(row?.amount)?row.amount:0),0);
    if(!Number.isFinite(ledgerTotal)||ledgerTotal>account.balance)return reject(409,'wallet_reconciliation_required');
    if(account.balance<price)return reject(409,'insufficient_balance');

    const scratch=Object.fromEntries(FIELDS.map(field=>[field,structuredClone(account[field])]));
    const delivery=deliver(scratch,lines);
    if(!delivery||delivery.unsupported?.length||
       ['pool','snooker','airHockey'].reduce((sum,target)=>sum+(delivery[target]?.length??0),0)!==lines.length)
      return reject(409,'ownership_review_required');
    const inventory=Object.fromEntries(FIELDS.map(field=>[field,scratch[field]]));
    if(Object.values(inventory).some(value=>!value||typeof value!=='object'||Array.isArray(value)))
      return reject(409,'ownership_review_required');

    const ledger={transactionId,type:'storefront',token:'TPG',status:'delivered',amount:-price,
      detail:'Synthetic storefront purchase',date:clock(),items:lines.map(({slug,type,optionId,price})=>({slug,type,optionId,price}))};
    if(!enabled({env,db:User.db})) return reject(503,'storefront_cas_sandbox_disabled');
    const updated=await User.findOneAndUpdate({
      _id:account._id,accountId:resolvedAccountId,isBanned:{$ne:true},
      balance:{$eq:account.balance,$gte:price},'transactions.transactionId':{$ne:transactionId},
      ...conditions(account)
    },{$inc:{balance:-price},$set:inventory,$push:{transactions:ledger}},
    {new:true,runValidators:true}).lean();
    if(updated)return {status:200,body:{balance:updated.balance,transactionId,replayed:false}};
  }
  return reject(409,'wallet_retry_required');
}
