import {
  POOL_ROYALE_HDRI_VARIANTS,
  POOL_ROYALE_STORE_ITEMS
} from '../webapp/src/config/poolRoyaleInventoryConfig.js';

const REQUIRED_CHECKERS_HDRI_IDS = [
  'churchMeetingRoom',
  'polyHavenStudio',
  'cinemaLobby',
  'warmBar',
  'pineAttic',
  'rostockArches',
  'vignaioliNight',
  'stPetersSquareNight',
  'zwingerNight',
  'winterEvening',
  'rathaus',
  'newmanLobby',
  'lapa',
  'medievalCafe',
  'crossfitGym',
  'voortrekkerInterior'
];

describe('Checkers Battle Royal shared HDRI catalog', () => {
  test('keeps historical HDRI receipt identifiers', () => {
    const ids = new Set(POOL_ROYALE_HDRI_VARIANTS.map((option) => option.id));
    REQUIRED_CHECKERS_HDRI_IDS.forEach((id) => {
      expect(ids.has(id)).toBe(true);
    });
  });

  test('never offers retired environments for sale', () => {
    expect(POOL_ROYALE_STORE_ITEMS.some((item) => item.type === 'environmentHdri')).toBe(false);
  });
});
