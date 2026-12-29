import React, {act} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter, useNavigate} from 'react-router-dom';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import BlackwaterNovember from './BlackwaterNovember';

const city = vi.hoisted(() => ({
  warmSoloCity: vi.fn(), warmCareerPlayer: vi.fn()
}));
const profile=vi.hoisted(()=>({avatarScope:vi.fn(),readAvatar:vi.fn()}));
vi.mock('../../games/shared/avatarScanner/storage',()=>profile);
vi.mock('../../games/tiranastreets-november/soloCityWarmup.mjs', () => city);
vi.mock('../../games/blackwater-november/streetCareerEntry', () => ({
  loadStreetCareer: async () => ({default: ({careerAppearance,characterId}) => characterId || (careerAppearance ? 'Strict Career' : 'Other activity')})
}));
vi.mock('../../games/blackwater-november/unifiedEntry.mjs', () => ({unifiedEntry: () => ({})}));
vi.mock('../../games/blackwater-november/StoryOpeningVideo', () => ({StoryCareerGate: () => 'Story'}));
vi.mock('../../games/tiranastreets-november/revolucion/Revolucion', () => ({default: () => 'Revolucion'}));
vi.mock('../../games/tiranastreets-november/battle-royale/RoyaleCityPreview', () => ({default: () => 'Royale'}));
vi.mock('../../games/tiranastreets-november/PlayerPicker', () => ({PlayerPicker: () => 'Picker'}));

const career = '?mode=ai&activity=street-career';
let root, host, navigate;
function Game() {
  navigate = useNavigate();
  return <BlackwaterNovember/>;
}
const mount = async search => act(async () => {
  root.render(<MemoryRouter initialEntries={['/games/tiranastreets'+search]}><Game/></MemoryRouter>);
});

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  host = document.createElement('div');
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  sessionStorage.clear();
  localStorage.removeItem('accountId');
  profile.avatarScope.mockReset();
  profile.readAvatar.mockReset();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it('warms only the verified body of an enabled local head, without exposing its scan',async()=>{
  profile.avatarScope.mockReturnValue('current');
  profile.readAvatar.mockResolvedValue({enabled:true,body:'rpm-current',blob:'private'});
  await mount(career);
  const [{character}]=city.warmCareerPlayer.mock.calls[0];
  expect(character.url).toBe('/assets/pool-royale/readyplayer.me.glb');
  expect(character).not.toHaveProperty('blob');
  await act(async()=>navigate(career+'&character=turi'));
  expect(city.warmCareerPlayer.mock.calls[1][0].character.id).toBe('turi');
  expect(profile.readAvatar).toHaveBeenCalledTimes(1);
  profile.readAvatar.mockResolvedValue({enabled:false,body:'operator'});
  await act(async()=>navigate(career));
  expect(city.warmCareerPlayer.mock.calls[2][0].character).toBeUndefined();
});

it('ignores a delayed avatar read after the player picks another character',async()=>{
  let finish;
  profile.avatarScope.mockReturnValue('current');
  profile.readAvatar.mockReturnValue(new Promise(resolve=>{finish=resolve;}));
  await mount(career);
  expect(city.warmSoloCity).toHaveBeenCalledTimes(1);
  await act(async()=>navigate(career+'&character=media-ali'));
  await act(async()=>finish({enabled:true,body:'operator'}));
  expect(city.warmCareerPlayer).toHaveBeenCalledTimes(1);
  expect(city.warmCareerPlayer.mock.calls[0][0].character.id).toBe('media-ali');
});

it('starts the mandatory city and player reads together and cancels on a same-page change of activity', async () => {
  await mount(career);
  expect(host.textContent).toBe('Strict Career');
  expect(city.warmSoloCity).toHaveBeenCalledTimes(1);
  expect(city.warmCareerPlayer).toHaveBeenCalledTimes(1);
  const {signal} = city.warmCareerPlayer.mock.calls[0][0];
  expect(signal.aborted).toBe(false);
  expect(city.warmSoloCity.mock.calls[0][0].signal).toBe(signal);
  await act(async () => navigate('?mode=ai&activity=explore'));
  expect(signal.aborted).toBe(true);
  expect(host.textContent).toBe('Other activity');
  expect(city.warmCareerPlayer).toHaveBeenCalledTimes(1);
  await act(async () => navigate(career));
  expect(city.warmCareerPlayer).toHaveBeenCalledTimes(2);
  expect(city.warmCareerPlayer.mock.calls[1][0].signal.aborted).toBe(false);
});

it.each(['?mode=online', '?mode=revolucion', '?mode=royale-local-3d', career+'&storyPreview=ch01-return'])(
  'does not start either Career transfer in %s', async search => {
    await mount(search);
    expect(city.warmCareerPlayer).not.toHaveBeenCalled();
    expect(city.warmSoloCity).not.toHaveBeenCalled();
  }
);

it('resolves only local catalog IDs and aborts the old transfer on a change of player', async()=>{
  await mount(career+'&character=venue-guest-7');
  expect(host.textContent).toBe('venue-guest-7');
  const first=city.warmCareerPlayer.mock.calls[0][0];
  expect(first.character.url).toMatch(/venue-guests\/iris\.glb$/);
  await act(async()=>navigate(career+'&character=media-ali'));
  expect(first.signal.aborted).toBe(true);
  expect(host.textContent).toBe('media-ali');
  expect(city.warmCareerPlayer.mock.calls[1][0].character.citizen).toBe(2);
  await act(async()=>navigate(career+'&character=https://example.org/evil.glb'));
  expect(host.textContent).toBe('Strict Career');
  expect(city.warmCareerPlayer.mock.calls[2][0].character).toBeUndefined();
  await act(async()=>navigate('?mode=ai&activity=explore&character=media-ali'));
  expect(host.textContent).toBe('Other activity');
  expect(city.warmCareerPlayer).toHaveBeenCalledTimes(3);
});

it('keeps the same character on a club return without overriding a fresh profile launch',async()=>{
  await mount(career+'&character=media-ergi');
  await act(async()=>navigate(career+'&returnVenue=pyramid'));
  expect(host.textContent).toBe('media-ergi');
  await act(async()=>navigate(career));
  expect(host.textContent).toBe('Strict Career');
  await act(async()=>navigate(career+'&returnVenue=pyramid'));
  expect(host.textContent).toBe('Strict Career');
});

it('reserves the club return choice for the account that selected it',async()=>{
  localStorage.setItem('accountId','first');
  await mount(career+'&character=media-ergi');
  localStorage.setItem('accountId','second');
  await act(async()=>navigate(career+'&returnVenue=pyramid'));
  expect(host.textContent).toBe('Strict Career');
  localStorage.setItem('accountId','first');
  await act(async()=>navigate(career+'&returnVenue=rinia'));
  expect(host.textContent).toBe('media-ergi');
});
