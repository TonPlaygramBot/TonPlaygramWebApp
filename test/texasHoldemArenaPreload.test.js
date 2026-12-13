import { warmTexasHoldemArenaAssetsFromLobby } from '../webapp/src/utils/texasHoldemArenaPreload.js';

jest.mock('../webapp/src/config/texasHoldemOptions.js', () => ({
  TEXAS_CHAIR_THEME_OPTIONS: [{ source: 'polyhaven', assetId: 'chair' }],
  TEXAS_TABLE_THEME_OPTIONS: [{ source: 'polyhaven', assetId: 'table' }]
}));

describe('Texas Hold’em lobby assets', () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
    delete global.window;
    delete global.Image;
  });

  test('the server never preloads game assets', async () => {
    global.fetch = jest.fn();
    await warmTexasHoldemArenaAssetsFromLobby();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('the lobby only requests the two game models and card back, once across visits', async () => {
    const images = [];
    global.window = {};
    global.Image = class {
      set src(value) {
        images.push(value);
        queueMicrotask(() => this.onload());
      }
    };
    global.fetch = jest.fn(async url => ({
      ok: true,
      json: async () => ({
        gltf: { '2k': url + '.gltf' },
        hdr: { '8k': 'https://example.invalid/studio.hdr' }
      })
    }));
    await warmTexasHoldemArenaAssetsFromLobby();
    await warmTexasHoldemArenaAssetsFromLobby();
    expect(images).toHaveLength(1);
    expect(images[0]).toMatch(/\.png$/);
    expect(global.fetch.mock.calls.map(([url]) => url).sort()).toEqual([
      'https://api.polyhaven.com/files/chair',
      'https://api.polyhaven.com/files/chair.gltf',
      'https://api.polyhaven.com/files/table',
      'https://api.polyhaven.com/files/table.gltf'
    ]);
  });
});
