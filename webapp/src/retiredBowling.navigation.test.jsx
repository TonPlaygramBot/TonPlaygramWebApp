import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import { expect, test, vi } from 'vitest';
import gamesCatalog from './config/gamesCatalog.js';
import { GAME_PACK_DEFINITIONS } from './pwa/gamePackDefinitions.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const app = readFileSync('src/App.jsx','utf8');
const slugs = ['bowling-royale','bowlingroyale','bowlingroyal','bowling','snow-sled','oligarchs'];
const retiredRoutes = [...app.matchAll(/<Route path="(\/games\/[^"]+)" element={<Navigate to="\/games" replace \/>} \/>/g)].map(match=>match[1]);
function CurrentLocation(){const loc=useLocation();return <h1>{loc.pathname}{loc.search}{loc.hash}</h1>;}

test.each(slugs.flatMap(slug=>[slug,`${slug}/lobby?mode=career`,`${slug}/old-link#history`]))(
  'retired link %s returns to the Games catalogue rather than the generic lobby',
  async(path)=>{
    const slug=path.split('/')[0];
    expect(retiredRoutes).toContain(`/games/${slug}/lobby`);
    expect(retiredRoutes).toContain(`/games/${slug}/*`);
    expect(app).toContain('path="/games/:game/lobby" element={<Lobby />}');
    const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
    try {
      await act(async()=>root.render(
        <MemoryRouter initialEntries={['/games/'+path]}>
          <Routes>
            {retiredRoutes.map(route=><Route key={route} path={route} element={<Navigate to="/games" replace/>}/>)}
            <Route path="/games/:game/lobby" element={<h1>Generic lobby</h1>}/>
            <Route path="/games" element={<CurrentLocation/>}/>
          </Routes>
        </MemoryRouter>
      ));
      expect(host.textContent).toBe('/games');
    } finally {await act(async()=>root.unmount());host.remove();}
  }
);

test('a stale Bowling enable flag cannot add a game card, invitation, native pack or reachable bundle',async()=>{
  vi.stubEnv('VITE_ENABLE_BOWLING_ROYALE','true');
  vi.resetModules();
  try{
    const {default:games,inviteGamesCatalog}=await import('./config/gamesCatalog.js');
    const {royalePreviewCards,royalePreviewEnabled}=await import('./config/royalePreviewRelease.js');
    expect(royalePreviewCards()).toEqual([]);
    expect(royalePreviewEnabled('bowling-royale')).toBe(false);
    expect(games.map(game=>game.slug)).toEqual(gamesCatalog.map(game=>game.slug));
    for(const catalog of [games,inviteGamesCatalog]){
      expect(catalog.some(game=>slugs.includes(game.slug))).toBe(false);
      for(const retained of ['poolroyale','tennisroyal','kartroyale','domino-royal'])expect(catalog.some(game=>game.slug===retained)).toBe(true);
    }
    expect(GAME_PACK_DEFINITIONS.some(pack=>pack.gameSlugs.some(slug=>slugs.includes(slug)))).toBe(false);
    expect(app).not.toContain('RoyalePreviewPage');
  }finally{vi.unstubAllEnvs();vi.resetModules();}
});
