import {
  TEXAS_HDRI_OPTIONS,
  TEXAS_HOLDEM_STORE_ITEMS
} from '../webapp/src/config/texasHoldemInventoryConfig.js';

const REQUIRED_TEXAS_HDRI_IDS = [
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

describe("Texas Hold'em HDRI inventory", () => {
  test('keeps historical HDRI receipt identifiers', () => {
    const ids = new Set(TEXAS_HDRI_OPTIONS.map((option) => option.id));
    REQUIRED_TEXAS_HDRI_IDS.forEach((id) => {
      expect(ids.has(id)).toBe(true);
    });
  });

  test('never offers retired environments for sale', () => {
    expect(TEXAS_HOLDEM_STORE_ITEMS.some((item) => item.type === 'environmentHdri')).toBe(false);
  });
});
