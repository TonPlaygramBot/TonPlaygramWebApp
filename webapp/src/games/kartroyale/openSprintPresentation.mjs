// The published labels refer to alternatives in the virtual city, not real navigation directions.
export const OPEN_SPRINT_CHOICES = Object.freeze([
  Object.freeze({id:'direct',label:'Via Dritan Hoxha',kilometres:'7.02 km'}),
  Object.freeze({id:'alternate',label:'Via Rruga e Kavajës',kilometres:'7.22 km'})
]);

export function openSprintChoice(id){
  return OPEN_SPRINT_CHOICES.find(choice=>choice.id===id);
}

export function openSprintMap(points,alternate){
  if(points.length<2)return null;
  const extent=alternate?[...points,...alternate]:points;
  const xs=extent.map(p=>p.x),zs=extent.map(p=>p.z);
  const x=(Math.min(...xs)+Math.max(...xs))/2,z=(Math.min(...zs)+Math.max(...zs))/2;
  const scale=Math.max(1,Math.max(...xs)-Math.min(...xs),Math.max(...zs)-Math.min(...zs))/86;
  const place=({x:px,z:pz})=>[(px-x)/scale+50,(pz-z)/scale+50];
  return {place,line:points.map(p=>place(p).join(',')).join(' '),alternate:alternate?.map(p=>place(p).join(',')).join(' ')};
}
