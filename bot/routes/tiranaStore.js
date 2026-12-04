import { Router } from 'express';
import User from '../models/User.js';
import { verifyRequestedIdentity, sendIdentityError } from '../middleware/accountIdentity.js';
import { verifiedSelfBalanceFilter } from '../utils/selfBalanceIdentity.js';
import { resolveAccountBalance } from '../utils/userUtils.js';
import { WEAPON_STORE_CATALOG } from '../../webapp/src/games/tiranastreets-november/weaponStoreCatalog.mjs';
import { checkoutTiranaStore, quoteTiranaStore, tiranaStoreSandboxEnabled } from '../utils/tiranaStoreCheckout.js';
import { applyTiranaStoreDebit } from '../utils/tiranaStoreMongo.js';

const sandboxEquipment = new Set(['armorCarrier','scope4x']);
const serverCatalog = new Map(WEAPON_STORE_CATALOG
 .filter(item=>item.available && item.category==='equipment' && sandboxEquipment.has(item.weaponId))
 .map(item=>[item.id,Object.freeze({sku:item.id,entitlementId:item.weaponId,label:item.displayName,priceTPG:item.priceTPG})]));
const router = Router();

router.use(async (req,res,next)=>{
 res.set('Cache-Control','private, no-store');
 if (!tiranaStoreSandboxEnabled(process.env,User.db)) return res.status(503).json({error:'tirana_purchases_disabled'});
 let claims;
 try { claims=await verifyRequestedIdentity(req); }
 catch (error) { return sendIdentityError(res,error); }
 const filter=verifiedSelfBalanceFilter(claims);
 if (!filter) return sendIdentityError(res);
 const hint=req.get('x-tpc-account-id');
 req.tiranaStoreContext={
  load:async()=>{
   const account=await User.findOne(filter)
     .select('accountId balance isBanned transactions.amount tiranaStreetsInventory tiranaStoreEntitlements').lean();
   return account && (!hint||hint===account.accountId) ? account : null;
  },
  atomicDebit:(change)=>applyTiranaStoreDebit(User,filter,change)
 };
 return next();
});

router.get('/',async (req,res,next)=>{
 try {
  const result=await quoteTiranaStore({...req.tiranaStoreContext,catalog:serverCatalog,resolveBalance:resolveAccountBalance});
  return res.status(result.status).json(result.body);
 } catch (error) { return next(error); }
});

router.post('/purchase',async (req,res,next)=>{
 const body=req.body;
 if (!body || Array.isArray(body) || typeof body!=='object' || Object.keys(body).sort().join(',')!=='requestId,sku')
  return res.status(400).json({error:'invalid_checkout'});
 try {
  const result=await checkoutTiranaStore({...req.tiranaStoreContext,catalog:serverCatalog,
   sku:body.sku,requestId:body.requestId,resolveBalance:resolveAccountBalance});
  return res.status(result.status).json(result.body);
 } catch (error) { return next(error); }
});

export default router;
