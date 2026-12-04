// NW visual layer only: named, source-tagged carriageway finishes in Laprakë
// and the west orbital approaches. Return 0 to let the existing owner decide.
// © OpenStreetMap contributors under ODbL 1.0: archived WORLD road records.
// The IDs select existing representative art; they are not exact local RGB.
const arterialNames = new Set(['rruga teodor keko','rruga dritan hoxha']);
const localNames = new Set([
  'rruga lord bajroni','rruga pandi dardha','rruga riza cuka',
  'rruga besnik hidri','rruga fiqiri basha','rruga marubi','rruga bruzi'
]);
const normalize = name => name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ');
const has = value => value!==undefined&&value!==null&&value!==false&&value!==0&&value!=='0'&&value!=='no'&&value!=='';
const valid = p => Array.isArray(p)&&p.length>=2&&Number.isFinite(p[0])&&Number.isFinite(p[1]);

export function nwCorridorGroundMaterialId(road, sidewalk=false) {
  if(sidewalk||!road||!valid(road.a)||!valid(road.b)||typeof road.name!=='string'||!road.way||
    ['bridge','tunnel','layer','covered','ford','walk','cycle'].some(k=>has(road[k]??road.tags?.[k]))||
    ['private','no'].includes(road.access??road.tags?.access)) return 0;
  const x=(road.a[0]+road.b[0])*.5,z=(road.a[1]+road.b[1])*.5;
  if(x< -5000||x>= -1400||z< -3500||z>=400)return 0;
  const name=normalize(road.name),arterial=arterialNames.has(name);
  if(!arterial&&!localNames.has(name))return 0;
  switch(road.tags?.surface){
    case 'asphalt':return arterial?2:4; // shared asphalt palettes, not geometry or sidewalk material
    case 'concrete':return 12;
    case 'compacted':return 17;
    default:return 0;
  }
}
