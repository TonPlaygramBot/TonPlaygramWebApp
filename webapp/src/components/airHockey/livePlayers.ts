import type {Object3D, WebGLRenderer} from 'three';
import {HumanModelLoader} from '../../games/tiranastreets/HumanModelLoader';
import {TURI_CHARACTER} from '../../config/playerCharacter.js';
import {listArenaCharacters} from '../../config/arenaCivilianCharacters.mjs';
import {disposeOwnedDetailedActor} from '../../games/shared/disposeOwnedDetailedActor.mjs';
import {bindVerifiedHumanRig} from '../../games/shared/humanRuntimeRig.mjs';
import {neutralDetailProfileForUrl, verifyNeutralDetailBytes, verifyNeutralDetailRig} from '../../games/tiranastreets-november/street-career/neutralDetailRoster.mjs';
import turi from '../../games/shared/humanRigProfiles/turi.rig.json';
import athletic from '../../games/shared/humanRigProfiles/neutral-detail-athletic-ac27945a.rig.json';
import {AirHockeyPlayer, type RinkDimensions} from './turiPlayer';

const turiBytes = 12156604;
const rival = listArenaCharacters('airhockey','sport-local-opponent')
  .find(c => c.id==='neutral-detail-athletic-v1' && c.sha256===athletic.sha256);
const profile = rival && neutralDetailProfileForUrl(rival.url);

export async function verifyRinkAsset(bytes:ArrayBuffer, away:boolean) {
  if (away) return !!profile && verifyNeutralDetailBytes(bytes,profile);
  if (bytes.byteLength !== turiBytes || !globalThis.crypto?.subtle) return false;
  const digest = await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')===turi.sha256;
}

// Binding must precede normalization. Each side uses the measured bind
// transforms, semantic joints and unmodified skin of its verified source.
export function createRinkPlayer(model:Object3D, dimensions:RinkDimensions, away:boolean, anisotropy:number) {
  if (away && (!profile || !verifyNeutralDetailRig(model,profile))) throw Error('Unexpected rival skin');
  const manifest = away ? athletic : turi;
  const rig = bindVerifiedHumanRig(model,manifest,manifest.sha256);
  const bones = new Map(manifest.bones.map(({semantic})=>[semantic.toLowerCase(),rig.bone(semantic)]));
  return new AirHockeyPlayer(model, dimensions, anisotropy, away, bones);
}

/** Local presentation only. The two mallet objects remain the sole inputs
 * for pose. Loading or retiring either player never delays a match. */
export function mountRinkPlayers(renderer:WebGLRenderer, parent:Object3D, dimensions:RinkDimensions,
  home:Object3D, opponent:Object3D, gripHeight:number) {
  const controller = new AbortController();
  const loader = new HumanModelLoader();
  loader.configure(renderer);
  const players = new Map<Object3D,AirHockeyPlayer>();
  const {signal} = controller;
  async function load(away:boolean, mallet:Object3D){
    const url = away ? rival?.url : TURI_CHARACTER.modelUrl;
    if (!url || signal.aborted) return;
    const response = await fetch(url,{signal,credentials:'same-origin'});
    const size = response.headers.get('content-length');
    const encoded = response.headers.get('content-encoding');
    const expected = away ? rival?.bytes : turiBytes;
    if (!response.ok || (size && (!encoded || encoded==='identity') && Number(size)!==expected)) {
      await response.body?.cancel();
      return;
    }
    const bytes = await response.arrayBuffer();
    if (signal.aborted || !await verifyRinkAsset(bytes,away) || signal.aborted) return;
    const {scene} = await loader.parseAsync(bytes,'');
    if (signal.aborted) { disposeOwnedDetailedActor(scene); return; }
    let actor:AirHockeyPlayer|undefined;
    try {
      actor=createRinkPlayer(scene,dimensions,away,renderer.capabilities.getMaxAnisotropy());
      actor.update(mallet,gripHeight);
      parent.add(actor.root);
      players.set(mallet,actor);
    } catch (error) {
      if(actor) actor.dispose(); else disposeOwnedDetailedActor(scene);
      throw error;
    }
  }
  // Slow connections can still finish during the match. The scene owns
  // cancellation even if only one side has finished decoding.
  void Promise.allSettled([load(false,home),load(true,opponent)]).then(()=>loader.dispose());
  return {
    update(){
      for(const [mallet,actor] of players) actor.update(mallet,gripHeight);
    },
    dispose(){
      controller.abort();
      for(const actor of players.values()) actor.dispose();
      players.clear();
    }
  };
}
