import { randomUUID } from 'node:crypto';
import { TPG_PRESALE_PILOT_TERMS as terms } from './presalePilotTerms.mjs';

const statusForReview = new Set(['payment_lookup_requires_review','late_payment_requires_review','payment_conflict','order_unavailable',
  'invalid_lookup','invalid_lookup_or_order']);
const writeConcern = {w:'majority'};
const initialDelay = 20_000;
const reviewAfter = 48*60*60*1000;

// Recover wallet deliveries independently of a buyer keeping Home open.
// Database leases coordinate multiple Render instances; settlement itself is idempotent.
export function createPresaleReconciler({orders,collectorAddress,settle,now=Date.now} = {}) {
  if (!orders?.find || !orders?.updateOne || !/^0:[0-9a-f]{64}$/.test(collectorAddress??'') ||
      typeof settle!=='function') throw new Error('presale reconciliation dependencies unavailable');
  async function initialize() {
    await orders.createIndex({offerVersion:1,collectorAddress:1,reconcileNextAt:1,paymentPresentedAt:1},
      {name:'presale_background_reconciliation'});
  }
  function eligible(at) {
    return {offerVersion:terms.offerVersion,collectorAddress,creditedAt:{$exists:false},
      reconcileReviewAt:{$exists:false},
      $and:[
        {$or:[{status:'awaiting_payment',paymentPresentedAt:{$type:'date'}},{status:'payment_finalized'}]},
        {$or:[{reconcileNextAt:{$exists:false}},{reconcileNextAt:{$lte:at}}]},
        {$or:[{reconcileLeaseUntil:{$exists:false}},{reconcileLeaseUntil:{$lte:at}}]},
      ]};
  }
  async function runOnce() {
    const at=new Date(now());
    const candidates=await orders.find(eligible(at),{projection:{_id:1,paymentPresentedAt:1,opensAt:1}})
      .sort({reconcileNextAt:1,paymentPresentedAt:1,_id:1}).limit(4).toArray();
    let processed=0;
    for(const row of candidates) {
      const lease=randomUUID(), current=new Date(now());
      const claimed=await orders.updateOne({_id:row._id,...eligible(current)},{$set:{
        reconcileLease:lease,reconcileLeaseUntil:new Date(current.getTime()+90_000)}},{writeConcern});
      if(claimed.modifiedCount!==1) continue;
      processed++;
      let status;
      try { status=(await settle({orderId:row._id}))?.status ?? 'checkout_unavailable'; }
      catch {status='checkout_unavailable';}
      const finished=new Date(now()), patch={reconcileLastAt:finished,reconcileLastStatus:status};
      if(status==='credited') patch.creditedAt=finished;
      else if(statusForReview.has(status) || finished.getTime()-(row.paymentPresentedAt?.getTime() ?? row.opensAt*1000)>=reviewAfter) {
        patch.reconcileReviewAt=finished;
      } else patch.reconcileNextAt=new Date(finished.getTime()+120_000);
      await orders.updateOne({_id:row._id,reconcileLease:lease},
        {$set:patch,$unset:{reconcileLease:'',reconcileLeaseUntil:''}},{writeConcern});
    }
    return processed;
  }
  return {initialize,runOnce};
}

export function startPresaleReconciliation({load,reportError=()=>{},intervalMs=initialDelay}={}) {
  if (typeof load!=='function') throw new Error('presale job loader required');
  let timer, stopped=false;
  async function tick() {
    if(stopped)return;
    try {const service=await load();if(service)await service.runOnce();}
    catch{reportError();}
    finally {if(!stopped)schedule();}
  }
  function schedule() {timer=setTimeout(tick,intervalMs);timer.unref?.();}
  schedule();
  return ()=>{stopped=true;clearTimeout(timer);};
}
