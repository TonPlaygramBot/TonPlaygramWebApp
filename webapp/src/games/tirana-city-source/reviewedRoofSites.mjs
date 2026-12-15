// Microsoft Global ML Building Footprints, CDLA Permissive 2.0.
// Rows are zero-based in the pinned tile. See docs/tirana-compact-roof-review.md.
// The scale reference uses nearby OSM buildings (© OpenStreetMap contributors, ODbL).
const rows=[
  [174864,6.4,[[2524.07,735.55],[2534.29,741.77],[2539.96,732.45],[2529.75,726.23]]],
  [91659,9.6,[[1275.41,-3324.82],[1287.78,-3328.84],[1285.14,-3336.95],[1272.77,-3332.93]]],
  [216173,6.4,[[1235.08,-3228.77],[1231.87,-3239.71],[1226.09,-3238.02],[1226.75,-3235.75],[1223.24,-3234.72],[1225.78,-3226.05]]],
  [115711,9.6,[[2152.44,2648.38],[2161.71,2644.25],[2155.25,2629.76],[2145.98,2633.89]]],
  [134561,9.6,[[3109.55,1664.63],[3114.06,1676.73],[3123.71,1673.14],[3119.2,1661.04]]],
  [33841,6.4,[[2442.47,1022.75],[2438.39,1010.79],[2424.86,1015.41],[2428.94,1027.37]]],
  [138055,9.6,[[2067.68,2714.45],[2067.8,2699.2],[2057.12,2699.12],[2057,2714.37]]],
  [143559,9.6,[[-3575.92,1312.39],[-3570.8,1321.35],[-3560.91,1315.71],[-3566.03,1306.74]]],
  [229006,6.4,[[-3684.28,1302.81],[-3691.89,1294.68],[-3701.1,1303.3],[-3693.49,1311.43]]],
  [192397,9.6,[[-2105.55,-1510.35],[-2108.73,-1511.5],[-2110.45,-1506.74],[-2103.9,-1504.37],[-2103.04,-1506.75],[-2099.07,-1505.32],[-2094.99,-1516.62],[-2102.33,-1519.27]]],
  [132270,9.6,[[3089.56,1721.2],[3089,1710.91],[3077.96,1711.51],[3078.51,1721.79]]],
  [204358,6.4,[[1709.18,159.76],[1720.78,164.77],[1724.99,155.02],[1713.39,150.01]]]
];

export const REVIEWED_ROOF_SITES=rows.map(([sourceRow,h,p])=>({
  id:String(7000000000000+sourceRow),p,h,sourceRow,sourceTile:'120233322',
  source:'Microsoft Global ML Building Footprints, Albania 2026-02-23',
  // Generic building classification lets the renderer add default windows.
  // This records only the presence of a building, with no assigned use.
  tags:{building:'yes'},neighbourhood:true,part:false,minHeight:0,holes:[],name:'',
  heightSource:'visual_estimate',heightMethod:'neighbourMedian',
  heightBasis:'Nearby low-rise median at game scale. Height, use and storey count unverified.'
}));
