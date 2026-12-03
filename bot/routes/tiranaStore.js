import { Router } from 'express';
import User from '../models/User.js';
import { verifyRequestedIdentity, sendIdentityError } from '../middleware/accountIdentity.js';
import { verifiedSelfBalanceFilter } from '../utils/selfBalanceIdentity.js';
import { resolveAccountBalance } from '../utils/userUtils.js';
import { WEAPON_STORE_CATALOG } from '../../webapp/src/games/tiranastreets-november/weaponStoreCatalog.mjs';
import { checkoutTiranaStore, quoteTiranaStore, tiranaStoreSandboxEnabled } from '../utils/tiranaStoreCheckout.js';
import { applyTiranaStoreDebit } from '../utils/tiranaStoreMongo.js';
import { commitStoreAmmo, readStoreAmmo } from '../utils/tiranaStoreAmmo.js';
import { applyTiranaAmmoChange } from '../utils/tiranaStoreAmmoMongo.js';

import { SANDBOX_PERMANENT_ENTITLEMENTS } from '../../webapp/src/games/tiranastreets-november/sandboxPermanentEntitlements.mjs';
const serverCatalog = new Map(WEAPON_STORE_CATALOG
 .filter(item=>item.available && Object.hasOwn(SANDBOX_PERMANENT_ENTITLEMENTS,item.id) && SANDBOX_PERMANENT_ENTITLEMENTS[item.id]===item.weaponId && ['equipment','sidearm'].includes(item.category))
 .map(item=>[item.id,Object.freeze({sku:item.id,entitlementId:item.weaponId,label:item.displayName,type:item.category==='equipment'?'equipment':'virtual-item',priceTPG:item.priceTPG})]));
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
     .select('accountId balance isBanned transactions.amount tiranaStreetsInventory tiranaStoreEntitlements tiranaAmmoReserve tiranaAmmoReceipts').lean();
   return account && (!hint||hint===account.accountId) ? account : null;
  },
  atomicDebit:(change)=>applyTiranaStoreDebit(User,filter,change),
  atomicApply:(change)=>applyTiranaAmmoChange(User,filter,change)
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
 if (!body || Array.isArray(body) || typeof body!=='object' || Object.keys(body).sort().join(',')!=='expectedPriceTPG,requestId,sku')
  return res.status(400).json({error:'invalid_checkout'});
 try {
  const result=await checkoutTiranaStore({...req.tiranaStoreContext,catalog:serverCatalog,
   sku:body.sku,requestId:body.requestId,expectedPriceTPG:body.expectedPriceTPG,resolveBalance:resolveAccountBalance});
  return res.status(result.status).json(result.body);
 } catch (error) { return next(error); }
});

router.get('/ammo',async(req,res,next)=>{
 try {const result=await readStoreAmmo(req.tiranaStoreContext.load);return res.status(result.status).json(result.body);}
 catch(error){return next(error);}
});
router.post('/ammo',async(req,res,next)=>{
 const body=req.body;
 const expected=body?.action==='purchase'?'action,requestId,sku':'action,requestId';
 if (!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).sort().join(',')!==expected)
  return res.status(400).json({error:'invalid_ammo_request'});
 try {
  const result=await commitStoreAmmo({...req.tiranaStoreContext,resolveBalance:resolveAccountBalance,
    action:body.action,requestId:body.requestId,sku:body.sku});
  return res.status(result.status).json(result.body);
 } catch(error){return next(error);}
});

export default router;
