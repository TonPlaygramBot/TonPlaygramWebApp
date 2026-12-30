import {lighterPose} from '../../revolucion/festivalIgnition.mjs';
import { isClub, arcadeGrip, inkGesture, novaFrame, staffFrame } from '../../revolucion/arcadeGrip.mjs';

// Player and nearby marchers use the same action clock as the held object
// and projectile. Coordinates are metres in the performer's facing frame.
export function marchHands(v,calm=false) {
  const kind = v.action?.kind ?? v.selected;
  const right = arcadeGrip(v,calm);
  let left;
  if (kind==='ink') left = inkGesture(v).anchor;
  if (isClub(kind)) {
    const shaft=staffFrame(v);
    left={right:right.right+.18*shaft.right,height:right.height+.18*shaft.height,forward:right.forward+.18*shaft.forward};
  }
  if (kind==='nova') {
    const barrel = novaFrame(v,calm);
    left = {right:right.right+.32*barrel.right, height:right.height+.32*barrel.height,
      forward:right.forward+.32*barrel.forward};
  }
  left=lighterPose(v.action,right,left) ?? left;
  return {right,left,open:!!v.action?.spent && kind!=='nova' && kind!=='pad' && !isClub(kind)};
}
