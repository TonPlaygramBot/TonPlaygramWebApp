import { configureTuriLoader, prepareCareerTuri } from '../shared/careerTuri.mjs';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { TURI_MODEL_URL } from '../../config/playerCharacter.js';
import type { Seat } from './engine';

// The local player always uses the same authored Turi as Tirana Streets.
// Keep the existing opponent athlete, including when online assigns seat 1.
export const athleteUrl = (seat: Seat, localSeat: Seat = 0) =>
  seat === localSeat
    ? TURI_MODEL_URL
    : `/assets/table-tennis/athlete-${seat === 0 ? 'male' : 'female'}.glb`;
export async function loadAthlete(url: string) {
  const authored = url === TURI_MODEL_URL;
  const loader = new GLTFLoader();
  if (authored) configureTuriLoader(loader);
  const { scene } = await loader.loadAsync(url);
  return { model: authored ? prepareCareerTuri(scene) : scene, authored };
}
