import type { HumanEyeView } from './shared/poolRoyalPlayerPose.ts';
import { PoolRoyalShotCamera } from './shared/poolRoyalShotCamera.ts';

export const SNOOKER_PLAYER_FOLLOW_THROUGH_MS = 900;
export {
  ROYAL_PLAYER_SHOT_FOV as SNOOKER_PLAYER_SHOT_FOV,
  ROYAL_CUE_BALL_SCREEN_Y as SNOOKER_CUE_BALL_SCREEN_Y,
  royalCueLineView as snookerRoyalFallbackEye
} from './shared/royalCameraControls.ts';

/** Use Pool Royal's contact hold and broadcast handoff with Snooker's cue-line fallback. */
export class SnookerRoyalShotCamera extends PoolRoyalShotCamera {
  beginShot(eye: HumanEyeView | null, fallback?: HumanEyeView): void {
    super.beginShot(eye ?? fallback ?? null);
  }

  resolve(options: Omit<Parameters<PoolRoyalShotCamera['resolve']>[0], 'now'> & {
    now?: number;
    impactPending?: boolean;
  }): HumanEyeView | null {
    return super.resolve({ ...options, now: options.now ?? performance.now() });
  }
}
