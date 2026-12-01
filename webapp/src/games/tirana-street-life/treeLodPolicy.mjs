/** Distance hysteresis retains the close prototype until the outer threshold,
 * and the medium prototype until returning inside the inner threshold. */
export function useMediumTree(distance,wasMedium=false,battery=false){
 return Number.isFinite(distance)&&distance>(wasMedium?(battery?25:45):(battery?35:55));
}
export const importedTreeBudget=battery=>battery?3:8;

/** Choose a single visible LOD for a broadleaf. A medium-only view should
 * not fetch the high-detail model while the smaller model is still loading. */
export function selectImportedTree(tree,battery,useMedium,bridge,close,medium){
 if(useMedium){
  medium.request();
  if(medium.add(tree,battery))return 'medium';
  if(!bridge||medium.unavailable)close.request();
  return close.add(tree,battery)?'close':null;
 }
 // A nearby tree can show its source-matched medium model while the close
 // asset loads, without recording that bridge as the preferred distance LOD.
 if(bridge&&!close.ready)medium.request();
 close.request();
 if(close.add(tree,battery))return 'close';
 if(bridge&&!close.ready&&medium.add(tree,battery))return 'bridge';
 return null;
}
