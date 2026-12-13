// These names keep receipts and older inventory records readable after the
// move to TonPlayGram Arena. They contain no asset locations or pricing.
const names = entries => Object.freeze(entries.map(([id, name]) => Object.freeze({ id, name })));

export const SHARED_ROOM_RECEIPTS = names([
  ['neonPhotostudio', 'Neon Photo Studio'],
  ['colorfulStudio', 'Colorful Studio'],
  ['dancingHall', 'Dancing Hall'],
  ['abandonedHall', 'Abandoned Hall'],
  ['mirroredHall', 'Mirrored Hall'],
  ['musicHall02', 'Music Hall 02'],
  ['oldHall', 'Old Hall'],
  ['abandonedGarage', 'Abandoned Garage'],
  ['vestibule', 'Vestibule'],
  ['sepulchralChapelRotunda', 'Sepulchral Chapel Rotunda'],
  ['polyHavenStudio', 'Poly Haven Studio'],
  ['cinemaLobby', 'Cinema Lobby'],
  ['churchMeetingRoom', 'Church Meeting Room'],
  ['warmBar', 'Warm Bar'],
  ['pineAttic', 'Pine Attic'],
  ['rostockArches', 'Rostock Arches'],
  ['vignaioliNight', 'Vignaioli Night'],
  ['stPetersSquareNight', 'St. Peters Square Night'],
  ['zwingerNight', 'Zwinger Night'],
  ['winterEvening', 'Winter Evening'],
  ['rathaus', 'Rathaus'],
  ['newmanLobby', 'Newman Lobby'],
  ['lapa', 'Lapa'],
  ['medievalCafe', 'Medieval Cafe'],
  ['crossfitGym', 'Crossfit Gym'],
  ['suburbanGarden', 'Suburban Garden'],
  ['countryTrackMidday', 'Countrytrack Midday'],
  ['autumnPark', 'Autumn Park'],
  ['rooitouPark', 'Rooitou Park'],
  ['rotesRathaus', 'Rotes Rathaus'],
  ['veniceDawn2', 'Venice Dawn 2'],
  ['piazzaSanMarco', 'Piazza San Marco'],
  ['voortrekkerInterior', 'Voortrekker Interior']
]);

export const COMPACT_ROOM_RECEIPTS = names([
  ['neonPhotostudio', 'Neon Photo Studio'],
  ['colorfulStudio', 'Colorful Studio'],
  ['dancingHall', 'Dancing Hall'],
  ['abandonedHall', 'Abandoned Hall'],
  ['mirroredHall', 'Mirrored Hall'],
  ['musicHall02', 'Music Hall 02'],
  ['oldHall', 'Old Hall'],
  ['blockyPhotoStudio', 'Blocky Photo Studio'],
  ['cycloramaHardLight', 'Cyclorama Hard Light'],
  ['abandonedGarage', 'Abandoned Garage'],
  ['vestibule', 'Vestibule'],
  ['countryClub', 'Country Club'],
  ['sepulchralChapelRotunda', 'Sepulchral Chapel Rotunda'],
  ['squashCourt', 'Squash Court']
]);
