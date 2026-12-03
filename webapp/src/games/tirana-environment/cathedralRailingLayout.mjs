/**
 * Date-verified visual cues; game placements are approximations, not a survey.
 * Align the short runs to the existing public map roads/paths. Never trace
 * panorama pixels or infer continuous fencing around either entire parcel.
 */
export const CATHEDRAL_RAIL_RUNS = [
  {id:'orthodox-curb-north',profile:'scroll',a:[-176.6,103],b:[-174.56,112.6]},
  {id:'orthodox-curb-south',profile:'scroll',a:[-172.4,123],b:[-168.38,141.6]},
  {id:'orthodox-steps-north',profile:'dark-picket',a:[-168.45,98],b:[-165.7,110.7]},
  {id:'orthodox-steps-south',profile:'dark-picket',a:[-162.2,125],b:[-159.65,136.8]},
  {id:'st-paul-west',profile:'gold-picket',a:[241.8,342.45],b:[265.2,337.4]},
  {id:'st-paul-east',profile:'gold-picket',a:[269.5,336.45],b:[288.3,332.5]}
];

export const CATHEDRAL_RAIL_RADIUS = 0.26;

export function splitCathedralRailRun({a,b,profile,id}, exclude = () => false, clear = () => true) {
  const length = Math.hypot(b[0]-a[0],b[1]-a[1]);
  const count = Math.ceil(length / 2.55);
  const at = t => [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  const result = [];
  for(let i=0;i<count;i++){
    const start = at(i/count), end = at((i+1)/count), center = at((i+0.5)/count);
    const halfSpan = length/count/2;
    if(clear(start,end,CATHEDRAL_RAIL_RADIUS) && !exclude(center[0],center[1],halfSpan+CATHEDRAL_RAIL_RADIUS)){
      result.push({id,profile,start,end,center,width:halfSpan*2});
    }
  }
  return result;
}
