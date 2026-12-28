import {supportsOrdinaryCoating} from '../tirana-neighbourhood/ordinaryCoatingQuality';
import {withVerifiedTreeMetadata} from './shared/verifiedStreetDecor.mjs';
import {phaseForSoloSignal,SOLO_SIGNAL_FIXTURES} from './shared/streetLayout.mjs';
import {SOLO_STREET_TREE_INFILL} from './soloStreetTreeInfill';
import {KAVAJE_21_CURBSIDE_TREES} from './kavaje21TreeFrontage';
import {DURRES_RETAIL_TREES,DurresRetailRailings} from './durresRetailStreetscape';
import {KAVAJE_MEDIAN_TREES,KavajeMedianRail} from './kavajeMedian';
import {aliDemiSurfaces} from './shared/aliDemiRecreation.mjs';
import type {GraphicsSetting, GraphicsPreset} from './graphicsQuality';
import {beginCityFrame} from './renderSettings';
import {attachEnhancements} from '../tirana-expansion/WorldEnhancements';
import {BusVisuals} from './population/BusVisuals';
import {CityStores} from './population/CityStores';
import {ImportedAssetVisuals} from './ImportedAssetVisuals';
import {importedFleet,IMPORTED_PLACEMENT_ORIGIN as ORIGIN} from '../blackwater-november/shared/importedPlacements.mjs';
import {tiranaImportedScenery} from '../tirana-landmarks/tiranaImportedScenery.mjs';
import {WEAPON_BY_ID} from './shared/weapons.mjs';
import {CityRenderer as BaseCityRenderer, type CityView} from './cityBaseRenderer';
import {WORLD} from './shared/world.mjs';
import {resolveNativeLandmarks} from '../tirana-landmarks/nativeLocations.mjs';
import {NativeLandmarkLayer} from '../tirana-landmarks/NativeLandmarkLayer';
import {replaceLegacyCityLandmarks} from '../tirana-landmarks/legacyReplacement';
import {AirMobilityVisuals} from './AirMobilityVisuals';
import type {State} from './shared/engine.mjs';
import {WeaponStoreInterior} from './WeaponStoreInterior';

// City campaign decorations share one immutable placement list across frames.
const soloStreetTrees=[...SOLO_STREET_TREE_INFILL,...DURRES_RETAIL_TREES,...KAVAJE_MEDIAN_TREES];
const props=tiranaImportedScenery(importedFleet).filter(v=>v.assetId&&!v.racingAsset&&!WEAPON_BY_ID.has(v.assetId))
  .map((v,i)=>({id:`original-${i}`,assetId:v.assetId,x:v.x+ORIGIN.x,z:v.z+ORIGIN.z}));

/** Preserve input, loading, gameplay and camera implementation while replacing
 * the city's landmark layer. Base renderer also owns source-informed façades. */
export class CityRenderer extends BaseCityRenderer {
  protected override get usesSoloSignalControls(): boolean { return true; }
  protected override get usesAliDemiFurniture(): boolean { return true; }
  private readonly durresRails=new DurresRetailRailings();
  private readonly kavajeRail=new KavajeMedianRail();
  private detailQuality?:GraphicsPreset;
  private readonly allowOrdinaryCoating:boolean;
  private readonly allowDetailedPlanters:boolean;
  private imported=new ImportedAssetVisuals();
  protected cityDetails:ReturnType<typeof attachEnhancements>;
  protected ownDetailUpdate=true;
  readonly nativeLandmarks: NativeLandmarkLayer;
  private aircraft?: AirMobilityVisuals;
  get airMobility() {
    return this.aircraft ??= new AirMobilityVisuals(this.scene);
  }
  readonly weaponStore: WeaponStoreInterior;
  readonly buses?: BusVisuals;
  readonly cityStores=new CityStores();
  constructor(root:HTMLDivElement, {sceneryOnly = false, careerDetail = false} = {}) {
    super(root, sceneryOnly, careerDetail);
    // Conservative launch scope: playable Tirana renderer with High quality
    // selected by the existing controls/governor, not the scenery adapter.
    this.allowOrdinaryCoating=!sceneryOnly;
    this.allowDetailedPlanters=!sceneryOnly;
    this.enableAerialRoadLighting();
    this.imported.configure(this.renderer);
    this.scene.add(this.imported.group,this.durresRails.group,this.kavajeRail.group);
    const {landmarks,issues}=resolveNativeLandmarks(WORLD);
    const replacement=replaceLegacyCityLandmarks(this.scene,landmarks,'tiranastreets');
    this.staticView?.prepareBatches();
    this.nativeLandmarks=new NativeLandmarkLayer(landmarks,{pyramidConcrete:true, eyesFacade:true, weatheredClock:true, mosqueMasonry:true});
    this.scene.add(this.nativeLandmarks.group);
    this.scene.userData.tiranaLandmarks={issues,...replacement};
    if (!sceneryOnly) {
      this.aircraft = new AirMobilityVisuals(this.scene);
      this.buses = new BusVisuals();
      this.scene.add(this.buses.group);
    }
    this.weaponStore=new WeaponStoreInterior();
    this.scene.add(this.cityStores.group);
    const recreation = aliDemiSurfaces(WORLD.origin);
    this.cityDetails=attachEnhancements(this.scene,undefined,{
      parkingAsphalt:()=>this.urbanRoads.aerialLightingSurface,
      paving:this, leafLight:true, recordSidewalkRoots:true, riniaWaterFinish:true, riniaSeatFlags:true,
      // The campaign already has a scanned plaza surface on the city mesh.
      useBasePaving: sceneryOnly, squareStoneFinish:true,squarePavingContact:true, tabakeveArchFinish:true, myslymCycleFinish:true, stableParkSurfaces:true, parkFinish:'leafy-lawn', supplementalTrees:sceneryOnly?soloStreetTrees:[...soloStreetTrees,...KAVAJE_21_CURBSIDE_TREES], photoFacades:true, modeledGlass:true, streetGlassWeather:this.streetGlassWeather, reviewedPaintResponse:true, careerDetail, cullFarTrees:true,bridgeCloseTreeDetail:true,compactTreeTransfer:true,sourceDistantBroadleaf:true,
      soloSignals:{fixtures:SOLO_SIGNAL_FIXTURES,phaseAt:phaseForSoloSignal},mapTree:withVerifiedTreeMetadata},{
      ...WORLD, parks:[...WORLD.parks, recreation.park],
      areas:[...WORLD.areas, recreation.skate, ...recreation.pitches]
    });
    this.urbanRoads.pavingPanels=this.cityDetails.perimeterWalls.pavingPanels;
    this.trimEuropaLowerGrass(this.cityDetails.ground.europaUnderlay);
    this.cityDetails.bindBuildings(this.scene,[this.nativeLandmarks.group,this.referenceFacades.group]);
    this.enableSidewalkTreeSoil([
      ...this.cityDetails.matureTrees.takeSidewalkRoots(),
      ...this.cityDetails.cityCompletion.trees.takeSidewalkRoots(),
    ]);
  }
  protected override initialCityVisualsReady(){return this.cityDetails.neighbourhood.mapped.ordinaryPlasterReady;}
  override render(state:State|null,playerId:string,dt:number,lobby:boolean,view?:CityView) {
    if(this.ownDetailUpdate)beginCityFrame(this.targetFps);
    this.cityDetails.neighbourhood.mapped.setOrdinaryCoating(
      this.allowOrdinaryCoating && supportsOrdinaryCoating(this.renderer.capabilities) && !this.renderer.getContext().isContextLost(),
      this.quality==='high',
      this.qualitySetting==='high' && this.quality==='high'
    );
    if(state){const viewer=state.players[playerId];if(viewer){this.buses?.update(state,viewer,dt,this.quality==='battery',this.cockpitCamera&&!lobby?viewer.carId:undefined);this.cityStores.update(state,viewer);}}
    this.nativeLandmarks.setPyramidSkyLight(1-this.atmosphere.current.night,this.atmosphere.current.cloud);
    this.nativeLandmarks.setEyesFacadeSkyLight(this.atmosphere.current.daylight,this.atmosphere.current.cloud);
    this.cityDetails.setRetailTime(this.atmosphere.current.hour,this.atmosphere.weekday);
    this.cityDetails.boulevardLights.setNight(this.atmosphere.current.night);
    if(this.ownDetailUpdate)this.cityDetails.update(view?.elapsed ?? state?.elapsed ?? 0,this.camera,view?.target ?? state?.players[playerId],this.quality==='battery');
    if(this.detailQuality!==this.quality){this.detailQuality=this.quality;
      this.nativeLandmarks.setBatteryMode(this.quality==='battery');
      this.weaponStore.setBatteryMode(this.quality==='battery');
    }
    if(state) {
      this.airMobility.update(state,dt);
      const p=state.players[playerId];if(p)this.imported.update(props,p,this.quality==='battery');
    }
    this.durresRails.update(this,this.camera.position);
    this.kavajeRail.update(this,this.camera.position);
    super.render(state,playerId,dt,lobby,view);
  }
  override setQuality(quality:GraphicsSetting) {
    super.setQuality(quality);
    this.cityDetails?.boulevardPlanters.setManualHighDetail(
      this.allowDetailedPlanters && this.qualitySetting==='high' && this.quality==='high'
    );
    this.nativeLandmarks?.setBatteryMode(this.quality==='battery');
    this.weaponStore?.setBatteryMode(this.quality==='battery');
  }
  override destroy() {
    if(this.disposed)return;
    this.durresRails.dispose();
    this.kavajeRail.dispose();
    this.cityDetails.dispose();
    this.imported.dispose();
    this.aircraft?.dispose();
    this.weaponStore.dispose();
    this.buses?.dispose();this.cityStores.dispose();
    this.nativeLandmarks.dispose();
    super.destroy();
  }
}
