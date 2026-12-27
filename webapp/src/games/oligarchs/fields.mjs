// Values are in fictional game credits. Place names describe the setting only.
export const GROUPS = {
  city: ['Tiranë', '#839eff'],
  coast: ['Bregdeti', '#49d6ce'],
  industry: ['Industria', '#fa926d'],
  tourism: ['Turizmi', '#d694ed'],
  transit: ['Infrastruktura', '#98ca84'],
  retail: ['Tregtia', '#f4c673']
};
export const SEATS = ['#50e2d3', '#fd7668', '#ad92ff', '#ffc653'];
const lot = (name, group, price, icon) => ({ type: 'lot', name, group, price, icon });
const civic = (name, type, icon) => ({ name, type, icon });
export const FIELDS = [
  civic('Nisja', 'start', 'flag'),
  lot('Blloku', 'city', 260, 'highrise'),
  lot('Astiri', 'city', 160, 'building'),
  civic('Lajmet', 'event', 'paper'),
  lot('Rriolli', 'coast', 210, 'wave'),
  lot('Fabrika', 'industry', 180, 'factory'),
  lot('Hotel & Vila', 'tourism', 230, 'hotel'),
  lot('Supermarket', 'retail', 150, 'store'),
  civic('Unaza e Re', 'tender', 'hammer'),
  lot('Durrësi', 'coast', 190, 'wave'),
  civic('Kontrolli', 'audit', 'scales'),
  lot('Sazani', 'tourism', 290, 'palm'),
  lot('Porti', 'transit', 225, 'anchor'),
  lot('Magazinat', 'industry', 150, 'factory'),
  civic('Aktualitet', 'event', 'paper'),
  lot('Lungomare', 'coast', 205, 'wave'),
  civic('Ura e Artë', 'tender', 'hammer'),
  lot('Zvërneci', 'tourism', 245, 'palm'),
  lot('Qendra', 'city', 275, 'highrise'),
  lot('Karburant', 'industry', 180, 'fuel'),
  civic('Banka', 'bank', 'bank'),
  lot('Restoranti', 'retail', 160, 'store'),
  lot('Transporti', 'transit', 175, 'bus'),
  lot('Dhërmiu', 'coast', 255, 'wave'),
  civic('Metroja', 'tender', 'hammer'),
  lot('Resorti', 'tourism', 285, 'hotel'),
  civic('Hetimi', 'audit', 'scales'),
  lot('Pallatet', 'city', 215, 'building'),
  lot('Koncesioni', 'transit', 235, 'bridge'),
  civic('Kronika', 'event', 'paper'),
  lot('Q. tregtare', 'retail', 220, 'store'),
  lot('Ksamili', 'coast', 265, 'wave')
].map((f, index) => Object.freeze({ ...f, index }));
// Four short interior links each replace three normal edges with one.
export const FORKS = [2, 10, 18, 26];
export const CREDIT = 40;
export const COST = 90;
export const ROUNDS = 12;
export const eventNames = [
  'Krizë ekonomike',
  'Taksë e re',
  'Protestë',
  'Sezoni turistik',
  'Vonesë administrative',
  'Panair biznesi'
];
