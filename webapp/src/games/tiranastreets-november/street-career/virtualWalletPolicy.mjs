/** The opt-in wallet build cannot turn client street-cash actions into TPG.
 * Refuse the local fallback at dispatch, not just in the panel. */
export function allowsLocalArsenalSpend(action,shopWalletBuild=false){
 return !shopWalletBuild || typeof action!=='string'||!action.startsWith('buy:');
}
export function isSignedShopEconomy(value){
 return value?.currency==='TPG' && value?.settlement==='webapp_in_app' &&
   value?.gear==='available' && value?.ammo==='awaiting_server_sku_and_consumption' &&
   value?.healing==='awaiting_server_sku' && value?.armor==='awaiting_server_sku' &&
   value?.missionRewards==='awaiting_verified_events';
}
