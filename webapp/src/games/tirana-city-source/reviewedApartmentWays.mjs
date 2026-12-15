// © OpenStreetMap contributors, ODbL 1.0. Geofabrik Albania, 2026-12-12.
// See docs/tirana-apartment-way-review.md for the source, exclusions and
// local scale references. No floor count is mapped for these three ways.
const rows=[
  ['1573773758',1,16,[[-1005.23,-937.09],[-1001.34,-925.7],[-968.05,-937.08],[-971.94,-948.46],[-975.83,-947.13]]],
  ['1576298693',1,16,[[1422.65,93.13],[1424.78,99.29],[1431.5,118.68],[1446.64,115.92],[1437.97,95.43],[1439.79,94.52],[1436.14,86.51]]],
  ['1576453334',2,19.2,[[1541.22,510.29],[1541.22,507.35],[1542.36,504.7],[1544.73,501.86],[1547.75,500.45],[1551.63,500.92],[1554.47,504.13],[1557.51,536.42],[1548.13,538.31]]]
];

export const REVIEWED_APARTMENT_WAYS=rows.map(([id,sourceVersion,h,p])=>({
  id,p,h,sourceVersion,sourceId:'way/'+id,source:'https://www.openstreetmap.org/way/'+id,
  tags:{building:'apartments'},neighbourhood:true,part:false,minHeight:0,holes:[],name:'',
  heightSource:'visual_estimate',heightMethod:'neighbourMedian',
  heightBasis:'Local apartment median at game scale. Height and storey count unverified.'
}));
