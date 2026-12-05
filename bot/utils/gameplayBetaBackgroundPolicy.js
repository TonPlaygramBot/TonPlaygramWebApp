import {gameplayBetaLocalOnlyRealtime} from './gameplayBetaRealtimePolicy.js';

/** Reuse the same narrow staging switch. This gates only reviewed API-hosted
 * side effects, not every independent worker or a staging database connection. */
export function gameplayBetaAllowsBackgroundWrites(env=process.env){
 return !gameplayBetaLocalOnlyRealtime(env).localOnly;
}
