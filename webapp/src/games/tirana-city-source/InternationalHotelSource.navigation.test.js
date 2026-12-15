// @vitest-environment node
import {gunzipSync} from 'node:zlib';
import {expect,it} from 'vitest';
import {readSourceArchive} from '../../../scripts/tirana/sourceArchive.mjs';
import {hotelTower} from './InternationalHotel';
import {REFERENCE_BUILDINGS} from './profiles.mjs';

it('reproduces the hotel geometry from both parts of archived OSM relation 14601695',()=>{
  const source=new URL('../../../../assets-source/tirana-urban/source.osm.json.gz',import.meta.url);
  const {elements}=JSON.parse(gunzipSync(readSourceArchive(source)).toString());
  const element=(type,id)=>elements.find(e=>e.id===id&&e.type===type);
  const member=(group,role,type)=>element(type,group.members.find(m=>m.role===role&&m.type===type).ref);
  const building=element('relation',14601695);
  const outline=member(building,'outline','way');
  const podium=member(building,'part','relation'),tower=member(building,'part','way');
  expect([outline.id,podium.id,tower.id]).toEqual([236566876,14679392,523969879]);
  expect(member(podium,'inner','way').nodes).toEqual(tower.nodes);
  expect(member(podium,'outer','way').nodes).toEqual([...outline.nodes].reverse());
  const projected=tower.nodes.slice(0,-1).map(id=>{
    const {lon,lat}=element('node',id);
    return [(lon-19.8188)*111320*Math.cos(41.3275*Math.PI/180),(41.3275-lat)*111320]
      .map(value=>Number(value.toFixed(2)));
  });
  expect(hotelTower).toEqual(projected);
  const profile=REFERENCE_BUILDINGS[outline.id];
  expect(profile.height).toBe(Number(tower.tags.height));
  expect(profile.shellHeight).toBe(profile.height*podium.tags['building:levels']/tower.tags['building:levels']);
},30000);
