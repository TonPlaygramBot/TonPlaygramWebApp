/** The shared User ledger and entitlement are updated in one MongoDB document. */
export function applyTiranaStoreDebit(User, ownershipFilter, {account,receipt,transaction}) {
 return User.findOneAndUpdate({
    ...ownershipFilter,
    accountId:account.accountId,
    isBanned:{$ne:true},
    balance:{$eq:account.balance,$gte:receipt.priceTPG},
    tiranaStreetsInventory:null,
    'tiranaStoreEntitlements.sku':{$ne:receipt.sku},
    'tiranaStoreEntitlements.requestId':{$ne:receipt.requestId},
    'tiranaAmmoReceipts.requestId':{$ne:receipt.requestId},
    'transactions.transactionId':{$ne:transaction.transactionId}
 }, {
    $inc:{balance:-receipt.priceTPG},
    $push:{transactions:transaction,tiranaStoreEntitlements:receipt}
 }, {new:true,runValidators:true,projection:{_id:0,balance:1}}).lean();
}
