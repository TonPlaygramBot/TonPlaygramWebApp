import {venueMediaRoles} from './city/marchRoles.mjs';

// This appearance belongs to the one existing named character. Keep its
// decoder/source available, but do not assign it to generic neutral citizens.
const media=venueMediaRoles.find(role=>role.id==='media-norest');
export const NOREST_CITIZEN_ID='tirana-citizen-'+media.citizen;
export const NOREST_CITIZEN_URL='/assets/tirana-streets/population/citizen-'+media.citizen+'.glb';

/** No effect on battle royale, multiplayer, other simulation roles or explicit
 * named/peer appearance choices. The caller resolves active solo Career. */
export function reserveNamedNeutralBody(career,actor){
 return career===true&&actor?.kind==='civilian'&&!actor.characterId;
}
export function isNorestCitizenBody(asset){
 return !!asset&&(asset.id===NOREST_CITIZEN_ID||asset.url===NOREST_CITIZEN_URL);
}
export function withoutNorestCitizenBody(pool){
 return pool.filter(a=>!isNorestCitizenBody(a));
}
