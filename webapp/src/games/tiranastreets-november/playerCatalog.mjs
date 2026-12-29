import {CAREER_TURI} from '../../config/playerCharacter.js';
/** Tirana Streets has one playable protagonist; the world cast is separate. */
export const PLAYER_CATALOG=Object.freeze([
  { id:'turi', label:'Turi', author:'User-supplied Turi workshop',
    licence:'User-supplied asset; no additional licence specified',
    changes:'Original leaner-build model, textures and Idle/Walk/Run clips preserved; gameplay uses the shared rig adapter.' }
].map(entry=>Object.freeze(entry)));
export const ORIGINAL_TURI_URL='/assets/tirana-streets/players/turi.glb';
const TURI=Object.freeze({id:CAREER_TURI.id,url:CAREER_TURI.url});
const ORIGINAL_TURI=Object.freeze({id:'turi',url:ORIGINAL_TURI_URL});
const legacyIds=new Set(['tactical','polish','agent-47','operator','royale-operator','quaternius-operator']);
export function normalizePlayerSelection(id){
 return id===TURI.id||legacyIds.has(id)?TURI.id:null;
}
export function playerAssetFor(id,manifest){
 if(!normalizePlayerSelection(id))return null;
 const entry=manifest?.players?.[TURI.id];
 if(entry?.rigValidated!==true||entry.url!==ORIGINAL_TURI.url)return null;
 const variant=entry.tirana27Appearance;
 return variant?.rigValidated===true&&variant.url===TURI.url&&variant.sha256===CAREER_TURI.sha256?TURI:ORIGINAL_TURI;
}
/** The picker still validates a loaded preview before launch. No old asset can
 * overwrite the fixed runtime default, including on direct or resumed entry. */
export function selectPlayerAsset(asset){
 if(!asset||asset.id!==TURI.id||(asset.url!==TURI.url&&asset.url!==ORIGINAL_TURI.url))throw new Error('Turi is the only playable character.');
}
export function selectedPlayerAsset(){return TURI;}
export function selectedPlayerUrl(){return TURI.url;}
