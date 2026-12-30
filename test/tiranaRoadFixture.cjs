// Synthetic roads have no registered buildings, tree collars or walls.
// Keep the actual clipping and sampling implementations with empty inputs.
module.exports=async function roadFixture(load,three,roadCore,fixtureAltitude){
 const env='../webapp/src/games/tirana-environment/';
 const terrain=await import('../webapp/src/games/tirana-east/cityTerrain.mjs');
 const shoulder=load('tirana-neighbourhood/asphaltShoulder.ts',{});
 const paving=load('tirana-environment/pavingPartition.ts',{three,'./roadSurfaceCore.mjs':roadCore});
 const edge=load('tirana-environment/streetEdgeFit.ts',{
  './pavingPartition':paving,'./roadSurfaceCore.mjs':roadCore,
  './perimeterWallCore.mjs':await import(env+'perimeterWallCore.mjs'),
  './fenceProfile.mjs':await import(env+'fenceProfile.mjs')
 });
 return {
  groundFootprints:function*(){return new paving.PavingMasks();},
  dependencies:{
   '../tirana-east/refineSurface':load('tirana-east/refineSurface.ts',{three}),
   '../tirana-environment/RoadExposure':load('tirana-environment/RoadExposure.ts',{three}),
   '../tirana-environment/wetStreetPresentation.mjs':await import(env+'wetStreetPresentation.mjs'),
   '../tirana-environment/asphaltMask':load('tirana-environment/asphaltMask.ts',{
    three,'./asphaltWear.mjs':await import(env+'asphaltWear.mjs'),
    './asphaltMask.generated':load('tirana-environment/asphaltMask.generated.ts',{})
   }),
   './asphaltShoulder':shoulder,
   './closeStreetScan':load('tirana-neighbourhood/closeStreetScan.ts',{'./asphaltShoulder':shoulder}),
   './StreetCovers':load('tirana-neighbourhood/StreetCovers.ts',{
    three,'../tirana-east/terrainCore.mjs':await import('../webapp/src/games/tirana-east/terrainCore.mjs'),
    './sidewalkLevels':load('tirana-neighbourhood/sidewalkLevels.ts',{
     three,'../tiranastreets/shared/streetLayout.mjs':{SIDEWALK_HEIGHT:.23}
    })
   }),
   '../tirana-environment/vehicleSky':load('tirana-environment/vehicleSky.ts',{
    three,'./skyRelief.mjs':await import(env+'skyRelief.mjs')
   }),
   './sidewalkTreeSoil':{},
   './durresRetailFinish':load('tirana-neighbourhood/durresRetailFinish.ts',{}),
   '../tirana-environment/reviewedBridgePaving.mjs':await import(env+'reviewedBridgePaving.mjs'),
   './walkReliefSampling':load('tirana-neighbourhood/walkReliefSampling.ts',{
    // The flat district fixture has zero height at every vertex. Keep
    // the real grid and sampler, with that same field for relief cuts.
    three,'../tirana-east/cityTerrain.mjs':fixtureAltitude?{...terrain,cityAltitude:fixtureAltitude}:terrain
   }),
   '../tirana-environment/streetEdgeFit':edge
  }
 };
};
