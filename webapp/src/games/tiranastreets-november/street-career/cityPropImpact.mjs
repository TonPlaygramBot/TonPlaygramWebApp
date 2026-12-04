/** Game-only response tags. These are arcade tuning, not material property estimates.
 * A prop earns a tag only after its visible placement and collision proxy agree. */
export const CITY_IMPACT_PROFILES=Object.freeze({
  tree:Object.freeze({bodyDamage:.84,occupantSeverity:.91,visual:'wood'}),
  railing:Object.freeze({bodyDamage:.66,occupantSeverity:.76,visual:'metal'}),
  signal:Object.freeze({bodyDamage:.58,occupantSeverity:.72,visual:'metal'}),
  bin:Object.freeze({bodyDamage:.25,occupantSeverity:.35,visual:'plastic'}),
  bench:Object.freeze({bodyDamage:.47,occupantSeverity:.63,visual:'wood'}),
});
export function cityPropImpact(kind){return Object.hasOwn(CITY_IMPACT_PROFILES,kind)?CITY_IMPACT_PROFILES[kind]:null;}
