// © OpenStreetMap contributors, ODbL 1.0. Geofabrik Albania, 2026-12-12.
// The enclosed building way alone defines collision. Its landuse polygon
// describes the wider work site. See docs/tirana-construction-status.md.
// Way v1, enclosing construction area, visual frontage edge, open ring (m).
const rows = [
  ['1567931236', '866028721', 3, [[-228.15,608.11],[-223.35,631.64],[-204.65,627.82],[-209.45,604.29]]],
  ['1568006555', '1290519116', 2, [[-896.35,1594.58],[-902.45,1617.59],[-872.09,1625.65],[-865.99,1602.64]]],
  ['1572364113', '1572364112', 0, [[1421.17,2996.16],[1425.51,3003.24],[1455.59,2984.78],[1451.25,2977.7]]],
  ['1572445870', '1539137894', 4, [[823.13,2848.41],[840.55,2852.84],[844.99,2826.87],[848.28,2796.28],[848.77,2764.71],[832.5,2763.73],[832.01,2789.38],[831.35,2794.14],[829.38,2818.81],[828.06,2824.89]]],
  ['1576453673', '1319068309', 3, [[2156.16,1285.95],[2160.78,1297.27],[2182.35,1288.46],[2177.73,1277.14]]],
  ['1576453674', '1319068309', 3, [[2205.17,1288.6],[2211.48,1305.54],[2234.54,1296.96],[2228.23,1280.01]]]
];

export const REVIEWED_WORK_SITES = rows.map(([id, constructionArea, gateEdge, p]) => ({
  id, p, constructionArea, gateEdge, sourceVersion:1, sourceId:'way/'+id,
  source:'https://www.openstreetmap.org/way/'+id, tags:{building:'construction'},
  neighbourhood:true, part:false, minHeight:0, holes:[], name:'', siteUnderConstruction:true,
  h:3.2, heightSource:'visual_estimate', heightBasis:'Construction placeholder. Height and storey count unknown.'
}));
