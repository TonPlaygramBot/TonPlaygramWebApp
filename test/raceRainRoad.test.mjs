import assert from 'node:assert/strict';
import test from 'node:test';
import {raceWeatherFromSearch,useRainRoad} from '../webapp/src/games/kartroyale/raceRainProfile.mjs';
const asphalt={network:false,freeDriving:false,surface:'asphalt'};
test('existing starts stay dry; local asphalt rain requires an explicit choice',()=>{
 assert.equal(raceWeatherFromSearch(''), 'dry');
 assert.equal(raceWeatherFromSearch('?weather=storm'), 'dry');
 assert.equal(useRainRoad(raceWeatherFromSearch('?weather=rain'),asphalt),true);
 assert.equal(useRainRoad('dry',asphalt),false);
});
test('wet asphalt optics never affect multiplayer, open driving, gravel or dirt',()=>{
 for(const mode of [{network:true},{freeDriving:true},{surface:'gravel'},{surface:'dirt'}])
    assert.equal(useRainRoad('rain',{...asphalt,...mode}),false);
});
