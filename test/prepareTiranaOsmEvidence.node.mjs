import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Readable} from 'node:stream';
import {test} from 'node:test';
import {fromOgrBuilding,prepare} from '../scripts/prepare-tirana-osm-evidence.mjs';

const shell=[[19.8294,41.3256],[19.8294,41.3255],[19.8295,41.3255],[19.8295,41.3256],[19.8294,41.3256]];
const feature=(patch={},poly=[[shell]])=>({type:'Feature',properties:{osm_way_id:'99',building:'apartments',...patch},geometry:{type:'MultiPolygon',coordinates:poly}});
const provenance={captureDate:'2026-12-01',sourceUrl:'https://download.geofabrik.de/europe/albania/albania-261201.osm.pbf',archiveSha256:'a'.repeat(64)};
test('uses current world projection and keeps source metres and storeys separate',()=>{
 const {feature:f}=fromOgrBuilding(feature({other_tags:{height:'18 m','building:levels':'6'}}));
 assert.equal(f.gameId,'99'); assert.equal(f.heightMetres,18);assert.equal(f.buildingLevels,6);
 assert.equal(f.p.length,4);assert(f.p[0][0]>880&&f.p[0][0]<900);assert(f.p[0][1]>205&&f.p[0][1]<220);
});
test('never treats relations, courtyard polygons or standalone building parts as matched shells',()=>{
 assert.equal(fromOgrBuilding(feature({osm_id:'99'})).excluded,'relation');
 assert.equal(fromOgrBuilding(feature({},[[shell,shell]])).excluded,'complex-or-empty-geometry');
 assert.equal(fromOgrBuilding(feature({building:null,'building:part':'yes'})).excluded,'not-building');
});
test('omits ambiguous feet, ranges, and numeric storey approximations',()=>{
 const {feature:f}=fromOgrBuilding(feature({other_tags:{height:'50 ft','building:levels':'3;4'}}));
 assert.equal(f.heightMetres,undefined);assert.equal(f.buildingLevels,undefined);
});
test('counts exclusions, accepts both sequence variants and hashes the exact input',async()=>{
 const data=JSON.stringify(feature())+'\n\u001e'+JSON.stringify(feature({osm_id:'5'}))+'\n';
 const result=await prepare(Readable.from([Buffer.from(data)]),provenance);
 assert.equal(result.geojsonSequenceSha256,createHash('sha256').update(data).digest('hex'));
 assert.deepEqual(result.preparation,{records:2,accepted:1,excluded:{relation:1}});
});
test('rejects duplicate accepted IDs and undated archives',async()=>{
 const data=JSON.stringify(feature())+'\n';
 await assert.rejects(prepare(Readable.from([data+data]),provenance),/Duplicate/);
 await assert.rejects(prepare(Readable.from([data]),{...provenance,sourceUrl:provenance.sourceUrl.replace('261201','latest')}),/dated/);
});
