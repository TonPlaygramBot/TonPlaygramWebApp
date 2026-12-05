// Only for the existing test-only signed checkout, never a launch catalog.
const ALLOW = new Map([
 ['armorCarrier',{category:'equipment'}],
 ['scope4x',{category:'equipment'}],
 ['sigsauerTacticalAttack',{category:'sidearm'}],
 ['polyMolotov01Attack',{category:'launcher',priceTPG:100}]
]);

export function buildSandboxTiranaGearCatalog(items) {
 const offers = new Map(), duplicates = new Set();
 for(const item of items) {
  const rule=ALLOW.get(item.weaponId);
  if(!item.available||!rule||item.category!==rule.category||item.id!==`tirana-${item.weaponId}`)continue;
  if(offers.has(item.id)||duplicates.has(item.id)){
   duplicates.add(item.id);
   offers.delete(item.id);
   continue;
  }
  const priceTPG=rule.priceTPG??item.priceTPG;
  if(!Number.isSafeInteger(priceTPG)||priceTPG<=0)continue;
  const molotov=item.weaponId==='polyMolotov01Attack';
  offers.set(item.id,Object.freeze({
   sku:item.id,entitlementId:item.weaponId,label:molotov?'Molotov · one-time unlock':item.displayName,
   type:item.category==='equipment'?'equipment':'virtual-item',priceTPG,delivery:'one_time_unlock'
  }));
 }
 return offers;
}
