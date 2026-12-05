/** Single-document compare-and-write; a confirmed ammo pack cannot debit without its reserve. */
export function applyTiranaAmmoChange(User, identity, {account,priorReserve,priorReceiptCount,receipt,transaction}) {
 const where={...identity,accountId:account.accountId,isBanned:{$ne:true},
   'tiranaStoreEntitlements.requestId':{$ne:receipt.requestId},
   'tiranaAmmoReceipts.requestId':{$ne:receipt.requestId},
   $expr:{$eq:[{$size:{$ifNull:['$tiranaAmmoReceipts',[]]}},priorReceiptCount]}};
 if (Object.hasOwn(account,'tiranaAmmoReserve')) where.tiranaAmmoReserve=priorReserve;
 else where.tiranaAmmoReserve={$exists:false};
 const update={$inc:{tiranaAmmoReserve:receipt.delta},$push:{tiranaAmmoReceipts:receipt}};
 if (transaction) {
  where.balance={$eq:account.balance,$gte:receipt.charge};
  where['transactions.transactionId']={$ne:transaction.transactionId};
  update.$inc.balance=-receipt.charge;
  update.$push.transactions=transaction;
 }
 return User.findOneAndUpdate(where,update,{new:true,runValidators:true,
   projection:{_id:0,balance:1,tiranaAmmoReserve:1}}).lean();
}
