// Explicit opt-in pair: the two existing smallest decoded-memory receipts.
export const NEUTRAL_DETAIL_PAIR_IDENTITIES=Object.freeze(['adult-older-formal-dark-suit','adult-fictional-service-formal']);
export function neutralDetailPairPartner(identity){
 return identity===NEUTRAL_DETAIL_PAIR_IDENTITIES[0]?NEUTRAL_DETAIL_PAIR_IDENTITIES[1]:identity===NEUTRAL_DETAIL_PAIR_IDENTITIES[1]?NEUTRAL_DETAIL_PAIR_IDENTITIES[0]:null;
}
export function neutralDetailPairAllowed(device){
 return Number.isFinite(device?.memory)&&device.memory>=8&&Number.isFinite(device?.cores)&&device.cores>=6&&device.saveData!==true;
}
export function browserNeutralDetailPairAllowed(){
 const nav=globalThis.navigator;
 return neutralDetailPairAllowed({memory:nav?.deviceMemory,cores:nav?.hardwareConcurrency,saveData:nav?.connection?.saveData});
}
