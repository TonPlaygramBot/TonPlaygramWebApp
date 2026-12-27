import { Group, Vector3 } from 'three';
import type { Scene } from 'three';
import { createArcadeEffects } from '../../revolucion/arcadeEffects';
import { createSurgeFX } from '../../revolucion/surgeFX';
import { createInkArc } from '../../revolucion/inkArc';
import { MarchAudio } from '../../revolucion/sound';
import type { CareerKitSimulation } from './careerKitSimulation.mjs';

// Reuse the district props and particle pools without loading any marchers,
// police, terrain or a second Turi. All contacts are already in city space.
export function createCareerKitView(scene:Scene) {
  const group=new Group(),offset=new Vector3();
  group.name='Career · Revolucion gear';
  const arcade=createArcadeEffects(),surge=createSurgeFX(),ink=createInkArc();
  const audio=new MarchAudio();
  group.add(arcade.group,surge.group,ink.group);
  scene.add(group);
  return {
    audio,
    draw(frame:CareerKitSimulation,calm:boolean) {
      group.visible=frame.visible;
      if (!group.visible) return;
      offset.y=frame.height;
      arcade.update(frame,calm,offset);
      surge.update(frame,calm,offset);
      ink.update(frame as unknown as Parameters<typeof ink.update>[0],calm,offset);
    },
    dispose() {
      group.removeFromParent();
      audio.dispose();
      arcade.dispose();
      surge.dispose();
      ink.dispose();
    }
  };
}
