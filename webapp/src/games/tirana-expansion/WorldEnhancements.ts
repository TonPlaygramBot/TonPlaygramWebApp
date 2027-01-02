import {doorDistance} from '../tirana-street-life/businessDoor.mjs';
import type {StreetGlassWeather} from '../tirana-neighbourhood/upperFacade';
import {reviewedRetailSites} from '../tirana-street-life/reviewedRetailSites.mjs';
import {LanaBanks,LANA_TREES,seatBankTrees} from '../tirana-environment/LanaBanks';
import {SquareGardenLayer} from '../tirana-landmarks/SquareGardenLayer';
import {keepRiniaTree} from '../tirana-environment/riniaGardens.mjs';
import {SQUARE_GARDEN_TREES} from '../tirana-landmarks/squareGarden.mjs';
import {SeatedResidents} from '../tirana-street-life/SeatedResidents';
import {NorthernTransitLayer} from '../tirana-street-life/NorthernTransitLayer';
import {LEJ_LAJ_ID} from '../tirana-tabakeve/lejLajFrontage.mjs';
import {LAMCE_ID} from '../tirana-tabakeve/lamceFrontage';
import {ResidentialYards} from '../tirana-environment/ResidentialYards';
import {YARD_INFILL_ROWS} from '../tirana-environment/yardInfillData.mjs';
import {MappedPerimeterWalls} from '../tirana-environment/MappedPerimeterWalls';
import {EnvironmentMaterials} from '../tirana-environment/EnvironmentMaterials';
import {BoulevardLights} from '../tirana-environment/BoulevardLights';
import {BoulevardPlanterLayer} from '../tirana-environment/BoulevardPlanterLayer';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import {StreetKioskPilotLayer,StreetKiosks} from '../tirana-city-source/StreetKioskPilotLayer';
import {PublicWaterPointLayer} from '../tirana-environment/PublicWaterPointLayer';
import { CANOPY_TREES, type CanopyTree } from '../tirana-street-life/canopyRegistry.mjs';
import {UrbanMonumentLayer} from '../tirana-landmarks/UrbanMonumentLayer';
import {UrbanJunctionDetails} from '../tirana-landmarks/UrbanJunctionDetails';
import {TabakeveQuarterLayer} from '../tirana-tabakeve/TabakeveQuarterLayer';
import {DimensionalSigns} from '../tirana-street-life/DimensionalSigns';
import {RegionalArchitecture} from '../tirana-regional-detail/RegionalArchitecture';
import {HousingDetails} from '../tirana-east/HousingDetails';
import {EasternDistricts} from '../tirana-east/EasternDistricts';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {withVerifiedNeighbourhoodStorefront} from '../tirana-neighbourhood/verifiedStorefrontAnchors.mjs';
import {STREET_LIFE} from '../tirana-street-life/registry.mjs';
import {kavajeShops,nineShops} from '../tirana-street-life/nineShops';
import {storefrontOpenings} from '../tirana-street-life/shopWindows.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../tirana-street-life/additionalCommercialFrontages.mjs';
import {ARTERIAL_FRONTAGES} from '../tirana-street-life/arterialFrontageData.mjs';
import {LOCAL_SHOPS} from '../tirana-street-life/districtShops.mjs';
import {LOCAL_FUEL} from '../tirana-environment/mappedAmenitiesCore.mjs';
import {RegionalPanorama} from '../tirana-region/RegionalPanorama';
import {RegionalHorizon} from '../tirana-region/RegionalHorizon';
import {CityCompletionLayer,type SoloSignalPresentation} from '../tirana-city-completion/CityCompletionLayer';
import {FacadeCompletionLayer} from '../tirana-city-completion/FacadeCompletionLayer';
import {NeighbourhoodLayer} from '../tirana-neighbourhood/NeighbourhoodLayer';
import * as T from 'three';
import { InstitutionLayer } from '../tirana-city-source/InstitutionLayer';
import { INSTITUTION_BUILDING_IDS } from '../tirana-city-source/registry.mjs';
import { GroundDetailLayer, type ParkGroundOptions } from '../tirana-environment/GroundDetailLayer';
import { WorldEnhancements as ExistingEnhancements } from './BaseWorldEnhancements';
import { ShopfrontDetails } from '../tirana-region/ShopfrontDetails';
import { WORLD } from '../tiranastreets/shared/world.mjs';
import { CIVIC_SITES } from './geography.mjs';
import {
  StreetDetailLayer,
} from '../tirana-street-detail/StreetDetailLayer';
import { streetDetailsFor } from '../tirana-street-detail/sharedRoadDetails.mjs';
import { ParkAttractions, type ParkAttractionOptions } from '../tirana-environment/ParkAttractions';
import {KavajaRackLayer} from '../tirana-environment/KavajaRackLayer';
import { UrbanLifeLayer } from './UrbanLifeLayer';
import {StreetLifeLayer} from '../tirana-street-life/StreetLifeLayer';
import {MatureTreeLayer,type TreeLayerOptions} from '../tirana-street-life/MatureTreeLayer';
import {BuildingBrandLayer} from '../tirana-city-source/BuildingBrandLayer';
import {BUSINESS_SIGN_BUILDING_IDS} from '../tirana-city-source/businessSignRegistry.mjs';
import {REAL_STOREFRONT_BUILDING_IDS,FUEL_CANOPY_IDS} from '../tirana-street-life/registry.mjs';
export {
  disposeTree,
  originalAsset,
  CivicDetails,
  DajtiLayer
} from './BaseWorldEnhancements';
/** One shared street-detail integration, using the unchanged city metre frame. */
type MatureTreeFoliageOptions = Pick<TreeLayerOptions, 'cullFarTrees' | 'bridgeCloseTreeDetail' | 'compactTreeTransfer' | 'sourceDistantBroadleaf'>;
type EnhancementOptions = import('../tirana-city-completion/ParkingSurface').ParkingOptions & TreeLayerOptions & ParkAttractionOptions & ParkGroundOptions & {
  careerDetail?:boolean;
  paving?: import('../tirana-neighbourhood/raisedPaving').PavingSource;
  matureTreeFoliage?: MatureTreeFoliageOptions; supplementalTrees?: readonly CanopyTree[]; photoFacades?: boolean; modeledGlass?:boolean; streetGlassWeather?:StreetGlassWeather; reviewedPaintResponse?: boolean; soloSignals?:SoloSignalPresentation; mapTree?:(tree:CanopyTree)=>CanopyTree };

export class WorldEnhancements extends ExistingEnhancements {
  private readonly cullFarTrees:boolean;
  readonly monuments=new UrbanMonumentLayer();
  readonly junctionDetails:UrbanJunctionDetails;
  readonly dimensionalSigns:DimensionalSigns;
  readonly regionalArchitecture:RegionalArchitecture;
  readonly housing:HousingDetails;
  readonly eastern=new EasternDistricts();
  readonly tradeDetails:StreetLifeLayer;
  readonly fuelBrands:StreetLifeLayer;
  readonly panorama = new RegionalPanorama();
  readonly horizon: RegionalHorizon;
  private panoramaViewer = new T.Vector3();
  readonly shopfronts = new ShopfrontDetails(
    WORLD,
    new Set([...WORLD.buildings.filter(b=>b.neighbourhood).map(b=>b.id), ...CIVIC_SITES.map((s) => s.way), ...INSTITUTION_BUILDING_IDS, ...BUSINESS_SIGN_BUILDING_IDS, ...REAL_STOREFRONT_BUILDING_IDS, ...FUEL_CANOPY_IDS]),
    this.civic.errors
  );
  readonly institutions = new InstitutionLayer(undefined, this.civic.errors);
  readonly buildingBrands:BuildingBrandLayer;
  readonly streets: StreetDetailLayer;
  readonly boulevardLights=new BoulevardLights();
  readonly lanaBanks:LanaBanks;
  readonly squareGardens:SquareGardenLayer;
  readonly residents=new SeatedResidents();
  readonly transit:NorthernTransitLayer;
  readonly boulevardPlanters:BoulevardPlanterLayer;
  readonly perimeterWalls:MappedPerimeterWalls;
  readonly yards:ResidentialYards;
  readonly ground: GroundDetailLayer;
  readonly attractions:ParkAttractions;
  readonly kavajaRacks:KavajaRackLayer;
  readonly urbanLife:UrbanLifeLayer;
  readonly streetLife: StreetLifeLayer;
  nearbyBusiness(player:{x:number;z:number}){
    const bakery=this.tabakeve.bakeryEntrance;
    if(bakery&&Number.isFinite(doorDistance(bakery,player)))return bakery;
    return this.neighbourhood.nearestBusiness(player,this.streetLife.nearestBusiness(player));
  }
  readonly matureTrees: MatureTreeLayer;
  readonly neighbourhood: NeighbourhoodLayer;
  readonly cityCompletion: CityCompletionLayer;
  readonly publicWaterPoints: PublicWaterPointLayer;
  readonly streetKioskPilot:StreetKioskPilotLayer;
  readonly streetKiosks:StreetKiosks;
  readonly myslymKiosk:StreetKioskPilotLayer;
  readonly facadeCompletion: FacadeCompletionLayer;
  readonly tabakeve: TabakeveQuarterLayer;
  constructor(options: EnhancementOptions = {}, groundWorld: typeof WORLD = WORLD) {
    super(false);
    this.horizon = new RegionalHorizon(options.careerDetail);
    // Both close-detail kits must agree on who owns a ground-floor bay.
    // Do not reserve a window where the active race already excluded the shop.
    this.housing=new HousingDetails(undefined,options.modeledGlass?options.streetGlassWeather:undefined);
    const raceRibbon=options.track?ribbonExclusion(options.track):undefined;
    this.tabakeve=new TabakeveQuarterLayer(options);
    const overlapsShop=this.tabakeve.shopClearance(storefrontOpenings([...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES,
      ...ARTERIAL_FRONTAGES,...LOCAL_SHOPS,...NEIGHBOURHOOD.storefronts,...kavajeShops(),...nineShops().filter(s=>s.kind!=='building-sign')],raceRibbon));
    this.regionalArchitecture=new RegionalArchitecture(undefined,undefined,overlapsShop);
    this.cullFarTrees=!!options.cullFarTrees;
    this.buildingBrands=new BuildingBrandLayer(options);
    this.tradeDetails=new StreetLifeLayer({storefronts:reviewedRetailSites(NEIGHBOURHOOD.storefronts).map(withVerifiedNeighbourhoodStorefront).filter(s=>(!this.tabakeve.ownsLamce||s.id!==LAMCE_ID)&&(!this.tabakeve.ownsLejLaj||s.id!==LEJ_LAJ_ID)).filter(s=>['hairdresser','bakery','cafe','fast_food'].includes(s.shop||s.kind)||/barber|berber|hair/i.test(s.name)),stops:[],fuel:[],advertising:[]} as any,options,false,true);
    this.fuelBrands=new StreetLifeLayer({storefronts:LOCAL_FUEL,stops:[],fuel:[],advertising:[]} as any,options);
    this.attractions=new ParkAttractions(WORLD,options);
    this.urbanLife=new UrbanLifeLayer(options);
    this.boulevardPlanters=new BoulevardPlanterLayer(groundWorld,options);
    this.perimeterWalls=new MappedPerimeterWalls(groundWorld,options);
    this.perimeterWalls.enableStoneScan(new EnvironmentMaterials(true,true));
    this.dajti.retire();this.dajti.group.visible=false;
    this.dimensionalSigns=new DimensionalSigns(this.tabakeve.ownsBigLondon,
      options.careerDetail?id=>this.streetLife.signBacklight(id):undefined);
    this.group.add(this.dimensionalSigns.group,this.regionalArchitecture.group,this.housing.group,this.eastern.group);
    this.cityCompletion=new CityCompletionLayer(options, undefined, options.soloSignals, options.mapTree, this.perimeterWalls);
    this.junctionDetails=new UrbanJunctionDetails(options.track,WORLD);
    this.group.add(this.tabakeve.group,this.monuments.group,this.junctionDetails.group);
    this.facadeCompletion=new FacadeCompletionLayer(undefined,groundWorld.buildings,raceRibbon,overlapsShop,options?.modeledGlass?options.streetGlassWeather:undefined,this.housing.fittedHouses,options.careerDetail);
    this.lanaBanks=new LanaBanks(raceRibbon,options.careerDetail?options.streetGlassWeather:undefined);
    this.squareGardens=new SquareGardenLayer(raceRibbon);
    this.transit=new NorthernTransitLayer(raceRibbon,options.paving);
    this.group.add(this.lanaBanks.group,this.squareGardens.group,this.transit.group,this.residents.group);
    this.yards=new ResidentialYards(raceRibbon,undefined,groundWorld.buildings,YARD_INFILL_ROWS);
    this.publicWaterPoints=new PublicWaterPointLayer(raceRibbon,options.paving);
    this.streetKioskPilot=new StreetKioskPilotLayer(groundWorld,NEIGHBOURHOOD.places,raceRibbon);
    this.streetKiosks=new StreetKiosks(NEIGHBOURHOOD.places,raceRibbon);
    this.group.add(this.streetKiosks.group);
    this.myslymKiosk=new StreetKioskPilotLayer(groundWorld,NEIGHBOURHOOD.places,raceRibbon,'myslym-shyri');
    this.group.add(this.cityCompletion.group,this.facadeCompletion.group,this.publicWaterPoints.group,this.streetKioskPilot.group,this.myslymKiosk.group);
    this.neighbourhood=new NeighbourhoodLayer({...options,todiSparOwned:this.tabakeve.ownsTodiSpar,lejLajOwned:this.tabakeve.ownsLejLaj,bigLondonOwned:this.tabakeve.ownsBigLondon,lamceOwned:this.tabakeve.ownsLamce,vjosaOwned:this.tabakeve.ownsVjosa});
    this.streetLife=new StreetLifeLayer(undefined,options);
    const matureTrees=[...seatBankTrees(CANOPY_TREES).filter(keepRiniaTree),...SQUARE_GARDEN_TREES,...LANA_TREES,...(options.supplementalTrees??[])];
    this.kavajaRacks=new KavajaRackLayer(groundWorld,matureTrees,options);
    this.matureTrees=new MatureTreeLayer(options.mapTree?matureTrees.map(options.mapTree):matureTrees,options.matureTreeFoliage?{...options,...options.matureTreeFoliage}:options);
    // Photo-informed full façades now replace these three generic bay kits.
    this.civic.retire();
    this.civic.group.visible = false;
    this.ground = new GroundDetailLayer(groundWorld, options, this.civic.errors);
    this.group.add(this.ground.group, this.panorama.group, this.horizon.group);
    this.streets = new StreetDetailLayer(
      WORLD,
      streetDetailsFor(options.profile),
      this.civic.errors,
      options
    );
    this.group.add(
      this.tradeDetails.group,this.fuelBrands.group,this.institutions.group,
      this.buildingBrands.group,
      this.shopfronts.group,
      this.streets.group,
      this.boulevardLights.group,this.boulevardPlanters.group,
      this.perimeterWalls.group,
      this.yards.group,
      this.attractions.group,
      this.kavajaRacks.group,
      this.urbanLife.group,
      this.streetLife.group,
      this.matureTrees.group,
      this.neighbourhood.group
    );
  }
  bindBuildings(root: T.Object3D, excluded: readonly T.Object3D[] = []) {
    this.streets.bindBuildings(root, [this.group, ...excluded]);
  }
  setRetailTime(hour:number,weekday=2) {
    this.residents.hour=hour;
    this.transit.setTime(hour);
    this.streetLife.setRetailTime(hour,weekday);
    this.neighbourhood.setRetailTime(hour,weekday);
  }
  setNightRetail() {
    this.boulevardLights.setNight(1);
    this.streetLife.setNightRetail();
    this.residents.hour=22;
    this.transit.setNightRetail();
    this.neighbourhood.setNightRetail();
    this.facadeCompletion.setNightWindows();
    this.housing.setNightWindows();
    this.dimensionalSigns.setNightRetail();
    this.buildingBrands.setNightRetail();
    this.fuelBrands.setNightRetail();
    this.tradeDetails.setNightRetail();
  }

  override update(
    seconds: number,
    camera?: T.PerspectiveCamera,
    worldViewer?: { x: number; z: number },
    battery = false
  ) {
    super.update(seconds, camera);
    if(camera){
      this.group.updateWorldMatrix(true,false);
      camera.getWorldPosition(this.panoramaViewer);
      this.group.worldToLocal(this.panoramaViewer);
      this.panorama.update(this.panoramaViewer,camera);
      this.horizon.update(this.panoramaViewer,camera,battery);
    }
    let viewer = worldViewer;
    if (!viewer && camera) {
      this.group.updateWorldMatrix(true, false);
      const p = this.group.worldToLocal(
        camera.getWorldPosition(new T.Vector3())
      );
      viewer = { x: p.x, z: p.z };
    }
    this.regionalArchitecture.update(seconds,viewer,battery);
    this.housing.update(viewer,battery);this.eastern.update(seconds,viewer,battery);
    this.tradeDetails.update(seconds,viewer,battery);
    this.fuelBrands.update(seconds,viewer,battery);
    this.institutions.update(seconds, viewer, battery);
    this.buildingBrands.update(seconds, viewer, battery);
    this.dimensionalSigns.update(seconds,viewer,battery);
    this.shopfronts.update(seconds, viewer, battery);
    this.streets.update(seconds, viewer, battery);
    this.boulevardLights.update(viewer,battery);
    this.lanaBanks.update(seconds,viewer,battery,this.boulevardLights.darkness);
    this.squareGardens.update(viewer,battery);
    this.transit.update(seconds,viewer,battery);
    this.boulevardPlanters.update(viewer,battery);
    this.perimeterWalls.update(viewer,battery);
    this.yards.update(viewer,battery);
    this.ground.update(viewer, battery);
    this.attractions.update(seconds, viewer, battery);
    this.kavajaRacks.update(seconds,viewer,battery);
    if(viewer)this.publicWaterPoints.update(seconds,viewer,battery);
    this.urbanLife.update(seconds, viewer, battery);
    this.streetKioskPilot.update(viewer,battery);
    this.streetKiosks.update(viewer,battery);
    this.myslymKiosk.update(viewer,battery);
    this.streetLife.update(seconds,viewer,battery);
    this.matureTrees.update(seconds,viewer,battery,false,camera);
    this.neighbourhood.update(seconds,viewer,battery);
    if(viewer)this.residents.update(seconds,viewer,battery,this.streetLife.seats,this.transit.seats,this.neighbourhood.publicSeats);
    this.cityCompletion.update(seconds,viewer,battery,this.cullFarTrees?camera:undefined);
    this.facadeCompletion.update(seconds,viewer,battery,camera?this.panoramaViewer:undefined,this.neighbourhood.mapped.hasWall);
    this.tabakeve.update(seconds,viewer,battery);
    this.monuments.update(viewer,battery);
    this.junctionDetails.update(viewer,battery,seconds);
  }
  override retire() {
    this.regionalArchitecture.retire();
    this.housing.retire();this.eastern.retire();
    this.tradeDetails.retire();
    this.fuelBrands.retire();
    this.institutions.retire();
    this.buildingBrands.retire();
    this.ground.retire();
    this.kavajaRacks.retire();this.publicWaterPoints.retire();
    this.streets.retire();
    this.boulevardLights.retire();
    this.lanaBanks.retire();
    this.squareGardens.retire();
    this.residents.retire();
    this.transit.retire();
    this.boulevardPlanters.retire();
    this.perimeterWalls.retire();
    this.yards.retire();
    this.shopfronts.retire();
    this.urbanLife.retire();
    this.streetLife.retire();
    this.matureTrees.retire();
    this.neighbourhood.retire();
    this.cityCompletion.retire();
    this.facadeCompletion.retire();
    this.tabakeve.retire();
    super.retire();
  }
  override dispose() {
    this.regionalArchitecture.dispose();
    this.housing.dispose();this.eastern.dispose();
    this.panorama.dispose();
    this.horizon.dispose();
    this.tradeDetails.dispose();
    this.fuelBrands.dispose();
    this.institutions.dispose();
    this.buildingBrands.dispose();
    this.attractions.dispose();
    this.kavajaRacks.dispose();this.publicWaterPoints.dispose();this.streetKioskPilot.dispose();this.myslymKiosk.dispose();this.streetKiosks.dispose();
    this.ground.dispose();
    this.streets.dispose();
    this.boulevardLights.dispose();
    this.lanaBanks.dispose();
    this.squareGardens.dispose();
    this.residents.dispose();
    this.transit.dispose();
    this.boulevardPlanters.dispose();
    this.perimeterWalls.dispose();
    this.yards.dispose();
    this.dimensionalSigns.dispose();
    this.shopfronts.dispose();
    this.urbanLife.dispose();
    this.streetLife.dispose();
    this.matureTrees.dispose();
    this.neighbourhood.dispose();
    this.cityCompletion.dispose();
    this.facadeCompletion.dispose();
    this.tabakeve.dispose();
    this.monuments.dispose();
    this.junctionDetails.dispose();
    super.dispose();
  }
}
const layers = new WeakMap<T.Scene, WorldEnhancements>();
export function attachEnhancements(
  scene: T.Scene,
  origin = { x: 0, z: 0 },
  options: EnhancementOptions = {},
  groundWorld: typeof WORLD = WORLD
) {
  const previous = layers.get(scene);
  if (previous) return previous;
  const layer = new WorldEnhancements({
    ...options,
    profile: options.profile || (origin.x || origin.z ? 'fps' : 'street')
  }, groundWorld);
  layer.group.position.set(-origin.x, 0, -origin.z);
  scene.add(layer.group);
  layers.set(scene, layer);
  return layer;
}
