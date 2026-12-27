import React, {act} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter, useNavigate} from 'react-router-dom';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import BlackwaterNovember from './BlackwaterNovember';

const city = vi.hoisted(() => ({
  warmSoloCity: vi.fn(), warmCareerPlayer: vi.fn()
}));
vi.mock('../../games/tiranastreets-november/soloCityWarmup.mjs', () => city);
vi.mock('../../games/blackwater-november/streetCareerEntry', () => ({
  loadStreetCareer: async () => ({default: ({careerAppearance}) => careerAppearance ? 'Strict Career' : 'Other activity'})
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
  vi.clearAllMocks();
  vi.unstubAllGlobals();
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
