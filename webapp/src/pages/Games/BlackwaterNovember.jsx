import { Link, useLocation, useNavigate } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { StoryCareerGate } from '../../games/blackwater-november/StoryOpeningVideo';
import { storyReturnEnabled } from '../../games/tiranastreets-november/street-career/storyReturnPreview.mjs';
import { unifiedEntry } from '../../games/blackwater-november/unifiedEntry.mjs';
import { TiranaLoading } from '../../games/blackwater-november/TiranaLoading';
import { GameModeBoundary } from '../../games/shared/GameModeBoundary';
import { PlayerPicker } from '../../games/tiranastreets-november/PlayerPicker';
import { isStrictCareerEntry } from '../../games/tiranastreets-november/street-career/careerAppearanceGate.mjs';
import { selectedPlayerAsset } from '../../games/tiranastreets-november/playerCatalog.mjs';
import { loadStreetCareer } from '../../games/blackwater-november/streetCareerEntry';
import { useEffect, useState } from 'react';
import { warmCareerPlayer, warmSoloCity } from '../../games/tiranastreets-november/soloCityWarmup.mjs';

import {ROYALE_VS_AI_MODE,royaleVsAiEnabled} from '../../games/tiranastreets-november/battle-royale/royaleBetaEntry.mjs';

const StreetCareer = lazy(loadStreetCareer);
const Revolucion = lazy(() => import('../../games/tiranastreets-november/revolucion/Revolucion'));
const RoyaleCity=royaleVsAiEnabled(import.meta.env)?lazy(()=>import('../../games/tiranastreets-november/battle-royale/RoyaleCityPreview')):null;

export default function BlackwaterNovember() {
  const { search } = useLocation();
  const navigate = useNavigate();
  const [playerReady, setPlayerReady] = useState(() => !!selectedPlayerAsset());
  const onExit = () => navigate('/games/tiranastreets/lobby');
  const { operation, difficulty } = unifiedEntry(search);
  const storyPreview = storyReturnEnabled(search);
  const mode=new URLSearchParams(search).get('mode');
  const careerAppearance = isStrictCareerEntry(search, storyPreview);
  const online=mode==='online';
  const revolucion = mode === 'revolucion';
  const wantsRoyale=mode===ROYALE_VS_AI_MODE;
  const royale=!!RoyaleCity&&wantsRoyale;
  useEffect(() => {
    if (!playerReady || online || storyPreview || wantsRoyale || revolucion) return;
    const controller = new AbortController();
    const options = {signal: controller.signal, connection: navigator.connection};
    void warmSoloCity(options);
    if (careerAppearance) void warmCareerPlayer(options);
    return () => controller.abort();
  }, [playerReady, online, storyPreview, wantsRoyale, revolucion, careerAppearance]);
  if (revolucion) return <GameModeBoundary onBack={onExit}>
    <Suspense fallback={<TiranaLoading onBack={onExit} />}><Revolucion onExit={onExit} /></Suspense>
  </GameModeBoundary>;
  if (online) {
    return <main><p role="status">Online matches are unavailable in this restored version.</p>
      <Link to="/games/tiranastreets/lobby">Return to Tirana 27 lobby</Link>
    </main>;
  }
  if (wantsRoyale&&!RoyaleCity) {
    return <main><p role="status">Battle Royale VS AI is not available in this build.</p>
      <Link to="/games/tiranastreets/lobby">Return to Tirana 27 lobby</Link>
    </main>;
  }
  if (!playerReady) return <PlayerPicker chooseWeapons={royale || storyPreview} onStart={() => setPlayerReady(true)} onBack={onExit} />;
  if(royale&&RoyaleCity)return <GameModeBoundary onBack={onExit}>
    <Suspense fallback={<TiranaLoading onBack={onExit}/>}><RoyaleCity onExit={onExit}/></Suspense>
  </GameModeBoundary>;
  const game = <GameModeBoundary onBack={onExit}><Suspense fallback={<TiranaLoading onBack={onExit} />}>
    <StreetCareer key={storyPreview?'ch01-return-preview':operation ?? 'city'} onExit={onExit} initialOperation={operation} initialDifficulty={difficulty} storyPreview={storyPreview} careerAppearance={careerAppearance} />
  </Suspense></GameModeBoundary>;
  return storyPreview ? <StoryCareerGate onExit={onExit}>{game}</StoryCareerGate> : game;
}
