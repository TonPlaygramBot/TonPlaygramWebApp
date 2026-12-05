export const ROYALE_VS_AI_MODE = 'royale-local-3d';
export const ROYALE_VS_AI_URL = '/games/tiranastreets?mode=' + ROYALE_VS_AI_MODE;

/** Both the lobby link and the real 3D route use the same build-time gate. */
export function royaleVsAiEnabled(environment = {}) {
  return environment.DEV === true || environment.VITE_TIRANA_ROYALE_VS_AI === '1';
}
