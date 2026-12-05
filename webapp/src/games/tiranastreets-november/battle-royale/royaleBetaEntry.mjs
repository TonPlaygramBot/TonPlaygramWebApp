export const ROYALE_VS_AI_MODE = 'royale-local-3d';
export const ROYALE_VS_AI_URL = '/games/tiranastreets?mode=' + ROYALE_VS_AI_MODE;

/** The release offers the local VS AI beta; a build can explicitly disable it. */
export function royaleVsAiEnabled(environment = {}) {
  return environment.VITE_TIRANA_ROYALE_VS_AI !== '0';
}
