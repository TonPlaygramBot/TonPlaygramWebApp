import {Vector3, type Object3D, type WebGLRenderer} from 'three';
import {HumanModelLoader} from '../../games/tiranastreets/HumanModelLoader';
import {CAREER_TURI, TURI_CHARACTER} from '../../config/playerCharacter.js';
import {listArenaCharacters} from '../../config/arenaCivilianCharacters.mjs';
import {disposeOwnedDetailedActor} from '../../games/shared/disposeOwnedDetailedActor.mjs';
import {correctCasualWomanDepth} from '../../games/shared/casualWomanMaterialDepth.mjs';
import {bindVerifiedHumanRig} from '../../games/shared/humanRuntimeRig.mjs';
import {neutralDetailProfileForUrl, verifyNeutralDetailBytes, verifyNeutralDetailRig} from '../../games/tiranastreets-november/street-career/neutralDetailRoster.mjs';
import turi from '../../games/shared/humanRigProfiles/turi-b-hija-c99d2b79.rig.json';
import athletic from '../../games/shared/humanRigProfiles/neutral-detail-athletic-ac27945a.rig.json';
import female from '../../games/shared/humanRigProfiles/neutral-detail-female-7540d6ed.rig.json';
import {AirHockeyPlayer, type RinkDimensions} from './turiPlayer';

const turiBytes = CAREER_TURI.size;
const defaultRival = 'neutral-detail-athletic-v1';
const admitted = listArenaCharacters('airhockey','sport-local-opponent');
const rivals = [
  {id:'neutral-detail-female-v1', manifest:female, prepare:correctCasualWomanDepth},
  {id:defaultRival, manifest:athletic}
].flatMap(seat => {
  const source = admitted.find(c => c.id === seat.id && c.sha256 === seat.manifest.sha256);
  const profile = source && neutralDetailProfileForUrl(source.url);
  return source && profile ? [{...seat, source, profile}] : [];
});

// The local rematch button reloads the page. Remember only the last
// successfully mounted cosmetic ID, never a model URL or game state.
const lastRivalKey = 'airhockey.lastLocalRival';
let lastRival: string | null = null;
function chooseRival() {
  if (lastRival === null) {
    try { lastRival = sessionStorage.getItem(lastRivalKey); } catch { /* Storage is optional. */ }
  }
  return rivals.find(r => r.id !== lastRival) ?? rivals[0];
}
function rememberRival(id: string) {
  lastRival = id;
  try { sessionStorage.setItem(lastRivalKey, id); } catch { /* In-memory rotation still works. */ }
}

export async function verifyRinkAsset(bytes:ArrayBuffer, away:boolean, rivalId=defaultRival) {
  if (away) {
    const seat = rivals.find(r => r.id === rivalId);
    return !!seat && verifyNeutralDetailBytes(bytes,seat.profile);
  }
  if (bytes.byteLength !== turiBytes || !globalThis.crypto?.subtle) return false;
  const digest = await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')===turi.sha256;
}

// Binding must precede normalization. Each side uses the measured bind
// transforms, semantic joints and unmodified skin of its verified source.
export function createRinkPlayer(model:Object3D, dimensions:RinkDimensions, away:boolean, anisotropy:number, rivalId=defaultRival) {
  const seat = away ? rivals.find(r => r.id === rivalId) : undefined;
  if (away && (!seat || !verifyNeutralDetailRig(model,seat.profile))) throw Error('Unexpected rival skin');
  const manifest = seat?.manifest ?? turi;
  const rig = bindVerifiedHumanRig(model,manifest,manifest.sha256);
  if (seat?.prepare && !seat.prepare(model)) throw Error('Unexpected rival materials');
  // The verified binder rejects incomplete receipts and binds every entry above.
  const bones = new Map(manifest.bones.map(({semantic})=>[semantic.toLowerCase(),rig.bone(semantic)!]));
  return new AirHockeyPlayer(model, dimensions, anisotropy, seat?.id, bones);
}

/** Read the mallets for contact and the puck for gaze. Loading or retiring
 * either player never delays a match or modifies the simulation. */
export function mountRinkPlayers(renderer:WebGLRenderer, parent:Object3D, dimensions:RinkDimensions,
  home:Object3D, opponent:Object3D, gripHeight:number, puck:Object3D) {
  const rival = chooseRival();
  const focus = new Vector3();
  const controller = new AbortController();
  const loader = new HumanModelLoader();
  loader.configure(renderer);
  const players = new Map<Object3D,AirHockeyPlayer>();
  const {signal} = controller;
  async function load(away:boolean, mallet:Object3D){
    const url = away ? rival?.source.url : TURI_CHARACTER.modelUrl;
    if (!url || signal.aborted) return;
    const response = await fetch(url,{signal,credentials:'same-origin'});
    const size = response.headers.get('content-length');
    const encoded = response.headers.get('content-encoding');
    const expected = away ? rival.source.bytes : turiBytes;
    if (!response.ok || (size && (!encoded || encoded==='identity') && Number(size)!==expected)) {
      await response.body?.cancel();
      return;
    }
    const bytes = await response.arrayBuffer();
    if (signal.aborted || !await verifyRinkAsset(bytes,away,rival?.id) || signal.aborted) return;
    const {scene} = await loader.parseAsync(bytes,'');
    if (signal.aborted) { disposeOwnedDetailedActor(scene); return; }
    let actor:AirHockeyPlayer|undefined;
    try {
      actor=createRinkPlayer(scene,dimensions,away,renderer.capabilities.getMaxAnisotropy(),rival?.id);
      actor.update(mallet,gripHeight);
      parent.add(actor.root);
      players.set(mallet,actor);
      if (away) rememberRival(rival.id);
    } catch (error) {
      if(actor) actor.dispose(); else disposeOwnedDetailedActor(scene);
      throw error;
    }
  }
  // Slow connections can still finish during the match. The scene owns
  // cancellation even if only one side has finished decoding.
  void Promise.allSettled([load(false,home),load(true,opponent)]).then(()=>loader.dispose());
  return {
    update(elapsedMs:number){
      puck.getWorldPosition(focus);
      for(const [mallet,actor] of players) {
        actor.update(mallet,gripHeight);
        actor.followPuck(focus,elapsedMs);
      }
    },
    dispose(){
      controller.abort();
      for(const actor of players.values()) actor.dispose();
      players.clear();
    }
  };
}
