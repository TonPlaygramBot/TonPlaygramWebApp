/** Tirana Streets has one playable protagonist; the world cast is separate. */
export const PLAYER_CATALOG=Object.freeze([
  { id:'turi', label:'Turi', author:'User-supplied Turi workshop',
    licence:'User-supplied asset; no additional licence specified',
    changes:'Original leaner-build model, textures and Idle/Walk/Run clips preserved; gameplay uses the shared rig adapter.' }
].map(entry=>Object.freeze(entry)));
const TURI=Object.freeze({id:'turi',url:'/assets/tirana-streets/players/turi.glb'});
const legacyIds=new Set(['tactical','polish','agent-47']);
export function normalizePlayerSelection(id){
 return id===TURI.id||legacyIds.has(id)?TURI.id:null;
}
export function playerAssetFor(id,manifest){
 if(!normalizePlayerSelection(id))return null;
 const entry=manifest?.players?.[TURI.id];
 if(entry?.rigValidated!==true||entry.url!==TURI.url)return null;
 return TURI;
}
/** The picker still validates a loaded preview before launch. No old asset can
 * overwrite the fixed runtime default, including on direct or resumed entry. */
export function selectPlayerAsset(asset){
 if(!asset||asset.id!==TURI.id||asset.url!==TURI.url)throw new Error('Turi is the only playable character.');
}
export function selectedPlayerAsset(){return TURI;}
export function selectedPlayerUrl(){return TURI.url;}
