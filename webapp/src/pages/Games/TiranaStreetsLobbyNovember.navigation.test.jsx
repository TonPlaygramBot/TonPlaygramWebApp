// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../games/tiranastreets-november/PlayerPicker', () => ({
  PlayerPicker: ({onStart}) => <button type="button" onClick={onStart}>Start as Turi</button>,
}));
vi.mock('../../games/blackwater-november/streetCareerEntry', () => ({
  loadStreetCareer: vi.fn(() => Promise.resolve()),
}));
vi.mock('../../games/blackwater-november/careerWarmupPolicy.mjs', () => ({
  canWarmCareer: () => false,
}));

let container, root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  sessionStorage.clear();
  localStorage.removeItem('accountId');
  vi.unstubAllEnvs();
  vi.resetModules();
});

function LocationProof() {
  const {pathname, search} = useLocation();
  return <output>{pathname}{search}</output>;
}

async function showMenu() {
  const {default: Lobby} = await import('./TiranaStreetsLobbyNovember.jsx');
  act(() => root.render(<MemoryRouter initialEntries={['/games/tiranastreets/lobby']}>
    <Lobby/><LocationProof/>
  </MemoryRouter>));
}
const button = label => [...container.querySelectorAll('button')].find(b => b.textContent === label);
const link = label => [...container.querySelectorAll('a')].find(a => a.textContent === label);
function click(target) {
  act(() => target.dispatchEvent(new MouseEvent('click', {bubbles:true, cancelable:true, button:0})));
}

describe('Tirana 27 lobby', () => {
  it('links every portrait to its own Career player and keeps the profile option available',async()=>{
    await showMenu();
    const faces=[...container.querySelectorAll('.tsl-faces button')];
    const select=container.querySelector('.tsl-character select');
    const play=link('Play / Continue Career');
    expect(faces).toHaveLength(22);
    const positions=new Set();
    for(const [i,{value,text}] of [...select.options].entries()){
      const face=faces[i];
      expect(face.getAttribute('aria-label')).toBe(text);
      click(face);
      expect(select.value).toBe(value);
      expect([...container.querySelectorAll('.tsl-faces [aria-pressed=true]')]).toEqual([face]);
      const route=new URL(play.href);
      expect(route.searchParams.get('activity')).toBe('street-career');
      expect(route.searchParams.get('character')).toBe(value||null);
      if(value)positions.add(face.querySelector('span').style.backgroundPosition);
    }
    expect(positions.size).toBe(21);
    click(faces[0]);
    expect(play.search).toBe('?mode=ai&activity=street-career');
  });

  it('restores the selected role after a mobile back navigation for the same account',async()=>{
    const {rememberCareerChoice}=await import('../../games/tiranastreets-november/street-career/careerChoice');
    const {careerCharacter}=await import('../../games/tiranastreets-november/street-career/careerCast');
    localStorage.setItem('accountId','test-career');
    rememberCareerChoice(careerCharacter('media-ali'));
    await showMenu();
    expect(container.querySelector('.tsl-character select').value).toBe('media-ali');
    expect(container.querySelector('.tsl-faces button[aria-pressed=true]').getAttribute('aria-label')).toBe('Ali');
    expect(link('Play / Continue Career').search).toContain('character=media-ali');
  });

  it('keeps protests in Career without a second launch card', async () => {
    await showMenu();
    expect([...container.querySelectorAll('h2')].map(x=>x.textContent)).toEqual(['Career','Battle Royale']);
    expect(container.querySelector('a[href*="mode=revolucion"]')).toBeNull();
    expect(link('Play / Continue Career').closest('article').textContent).toContain('Walk into a protest');
  });

  it('separates the 20 Career roles from Turi and never sends the pick to Royale', async () => {
    await showMenu();
    const pick=container.querySelector('.tsl-character select');
    expect(pick.options).toHaveLength(22);
    expect(container.querySelector('.tsl-portrait')).toBeNull();
    expect(new Set([...pick.options].map(option=>option.textContent)).size).toBe(22);
    const roles=[...pick.options].slice(1);
    expect(roles.map(o=>o.textContent)).toEqual(['Turi','Agron','Ana','Arvina','Arben','Bora',
      'Edison','Iris','Hekuran','Baca','Ani','Arbër','Moku','Llano','Andi','Kristin','Artenisa',
      'Ergi','Norest','Turi 📹','Ali']);
    for(const option of roles){
      const portrait=container.querySelector('.tsl-faces button[title="'+option.textContent+'"]');
      expect(portrait?.getAttribute('aria-label')).toBe(option.textContent);
    }
    act(()=>{
      pick.value='venue-guest-4';
      pick.dispatchEvent(new Event('change',{bubbles:true}));
    });
    expect(pick.selectedOptions[0].textContent).toBe('Arvina');
    expect(parseFloat(container.querySelector('.tsl-portrait').style.backgroundPosition)).toBeCloseTo(100*4/6);
    click(button('Choose Battle Royale Mode'));
    expect(link('VS AI').search).toBe('?mode=royale-local-3d');
    click(link('Play / Continue Career'));
    expect(container.querySelector('output').textContent).toBe('/games/tiranastreets?mode=ai&activity=street-career&character=venue-guest-4');
  });

  it('enters Career without a cinematic route', async () => {
    await showMenu();
    expect(container.querySelector('video, a[href*="storyPreview"]')).toBeNull();
    click(link('Play / Continue Career'));
    expect(container.querySelector('output').textContent).toBe('/games/tiranastreets?mode=ai&activity=street-career');
  });

  it('discloses VS AI and non-clickable Online, then navigates to the existing 3D VS AI route', async () => {
    await showMenu();
    const toggle = button('Choose Battle Royale Mode');
    const panel = document.getElementById(toggle.getAttribute('aria-controls'));
    expect(panel.hidden).toBe(true);
    click(toggle);
    expect(panel.hidden).toBe(false);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(button('Online · Unavailable').disabled).toBe(true);
    expect(container.querySelector('a[href*="mode=online"]')).toBeNull();
    click(link('VS AI'));
    expect(container.querySelector('output').textContent).toBe('/games/tiranastreets?mode=royale-local-3d');
  });

  it('opens with the mode menu and offers Turi customization without blocking navigation', async () => {
    await showMenu();
    expect(button('Start as Turi')).toBeUndefined();
    click(button('Turi outfits'));
    click(button('Start as Turi'));
    expect(link('Play / Continue Career')).toBeDefined();
  });

  it('honors a build where VS AI is explicitly disabled', async () => {
    vi.stubEnv('VITE_TIRANA_ROYALE_VS_AI', '0');
    await showMenu();
    click(button('Choose Battle Royale Mode'));
    expect(button('VS AI · Unavailable in this build').disabled).toBe(true);
    expect(link('VS AI')).toBeUndefined();
  });
});
