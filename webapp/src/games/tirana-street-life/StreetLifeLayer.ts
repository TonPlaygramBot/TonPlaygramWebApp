import {businessDoor, careerWindowPlan, doorDistance, type BusinessDoor, type BusinessSite} from './businessDoor.mjs';
import {careerSignFace,installSignSpill,setSignSpill} from './businessSignLighting';
import {urbanLightLevel} from '../tirana-environment/urbanLightingCore.mjs';
import {shelterGlazing} from './shelterGlazing';
import {paintGenericFasciaText} from './genericFasciaText';
import {stopMount} from './stopMount';
import type {PavingSource} from '../tirana-neighbourhood/raisedPaving';
import {finish,transitFinish} from './TransitFinish';
import type {PublicSeat} from './SeatedResidents';
import {retailCapacity,RetailChanges,uploadRetailBatch} from './retailBatches';
import {reviewedRetailSites} from './reviewedRetailSites.mjs';
import {finishShop,paintShopFace,type ShopFace} from './ReviewedShopFinish';
import {finishNineShop,paintNineSign,signSlots} from './NineShopFinish';
import {kavajeShops,nineShops} from './nineShops';
import {ShopAwnings} from './ShopAwnings';
import {awningPlan,type Cover} from './awningPlan';
import {ProjectingSigns,projectingSign} from './ProjectingSigns';
import {ShopLettering} from './ShopLettering';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {todiVenues,kingsTrim,todiGrandConnectors} from './todiVenues.mjs';
import {drawTodiSign} from './todiSigns';
import {CoffeeCounterLayer} from './CoffeeCounterLayer';
import {coffeeCounters,counterTrim,type Counter} from './coffeeCounters.mjs';
import {shopOpen,weekMinute,shutterTravel,signPower} from './retailClock';
import {ShopWindowLayer} from './ShopWindowLayer';
import type {StreetGlassWeather} from '../tirana-neighbourhood/upperFacade';
import {shopTrim,windowPlan, type WindowPlan} from './shopWindows.mjs';
import {reviewedMyslymModels} from './reviewedMyslymFronts.mjs';
import {ARTERIAL_FRONTAGES} from './arterialFrontageData.mjs';
import {LOCAL_SHOPS} from './districtShops.mjs';
import {arterialFrontageModel} from './arterialFrontageModel.mjs';
import {regionalMarketFrontage} from '../tirana-neighbourhood/marketFrontages.mjs';
import {artistiTerraceModel,isArtistiTerraceSite} from './artistiTerrace.mjs';
import {mottaGardenModels} from './mottaGarden.mjs';
import {ShopPavingLayer} from './ShopPavingLayer';
import {OutdoorCafeLayer} from './OutdoorCafeLayer';
import {terraceClearance,curbConflict} from './terraceClearance.mjs';
import {courtyardTerraces,districtTerraces} from './districtTerraces.mjs';
import {cafeTerraceSites,reviewedCafeAwning,sourceTerrace} from './outdoorCafeCore.mjs';
import {clearStreetPoint} from '../tiranastreets/shared/streetSafety.mjs';
import {MAPPED_TREES} from '../tirana-city-source/registry.mjs';
import {TradeSignLayer} from './TradeSignLayer';
import {tradeSignFor,localFoodSign,floraWallSign} from './tradeSignStyle.mjs';
import {facadeBillboardModels,FACADE_BILLBOARD_PROVENANCE} from './facadeBillboards.mjs';
import {billboardAtlas,paintBillboards} from './billboardArtwork';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from './additionalCommercialFrontages.mjs';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {pointInUrbanBounds} from '../tiranastreets/shared/urbanBounds.mjs';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import * as T from 'three';
import {signReferenceFor,referencedAdvertising,SIGN_REFERENCES,type SignReference} from './signReferences.mjs';
import {CloseShopSigns} from './CloseShopSigns';
import {loadBrandArtwork,peekBrandArtwork} from './brandArtworkCache';
import {STREET_LIFE,type StreetLifeData,type Storefront} from './registry.mjs';
import {buildStreetModel,nearbyIndex,type StreetPart} from './streetModels.mjs';
import {reviewedPetroFrontage} from './reviewedPetroFrontage.mjs';
import {drawCentralLines,drawPlatformBoard,drawShelterPair} from './transitDiagram';
import {platformDirectory} from './platformDirectory';
import {centralTrim,drawBusMark} from './centralShopfronts.mjs';
import {BAR_WEST_ID,LAGUNA_BOULEVARD_ID,TOWER_SUSHI,boulevardStorefronts} from './boulevardBusinesses.mjs';
import {createWestTerrace,drawWestSign} from './BarWestTerrace';
import {storefrontBoard} from './verifiedStorefrontBoards.mjs';
import {mappedBusinessFascia,fasciaAtlasLayout} from './mappedBusinessFascia.mjs';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import type {StreetDetailOptions} from '../tirana-street-detail/StreetDetailLayer';
type Point={x:number;z:number};
type Part=StreetPart & {barberFallback?:boolean};
type Sign=ShopFace & {brand?:string;poster?:string;todiMark?:string};
type TradeSign=NonNullable<ReturnType<typeof tradeSignFor>>;
type Model=Point&{spill?:number;portal?:BusinessDoor;site?:BusinessSite;mount?:ReturnType<typeof stopMount>;seat?:PublicSeat;projecting?:ReturnType<typeof projectingSign>;cover?:Cover;clothVisible?:boolean;counter?:Counter;trim?:Part[];display?:WindowPlan;kit?:{name:string;width:number};tradeSign?:TradeSign;id:string;yaw:number;type:string;parts:Part[];signs:Sign[]};
type Data=Pick<StreetLifeData,'storefronts'|'stops'|'fuel'|'advertising'>;

function paintSign(ctx:CanvasRenderingContext2D,s:Sign,x:number,y:number,span:number){
   ctx.fillStyle=s.bg;ctx.fillRect(x,y,256*span,48*span);ctx.fillStyle=s.fg;
   ctx.font='600 27px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
   if(s.observed||s.fitted){
    ctx.save();ctx.translate(x,y);ctx.scale(span,span);paintShopFace(ctx,0,0,s);ctx.restore();return;
   }
   if(s.arcade){ctx.save();ctx.translate(x,y);ctx.scale(span,span);paintNineSign(ctx,0,0,s);ctx.restore();return;}
   if(s.busMark){drawBusMark(ctx,x,y,s.bg,s.fg);return;}
   if(s.westMark){drawWestSign(ctx,x,y);return;}
   if(s.todiMark){drawTodiSign(ctx,x,y,s.todiMark,s.text);return;}
   if(s.caption==='LINJAT'){
    const stop=s.platform&&platformDirectory().byNode.get(s.platform);
    const ratio=s.s[0]/s.s[1];
    ctx.save();ctx.translate(x,y);
    if(stop&&s.diagramX!==undefined)drawShelterPair(ctx,stop,ratio);
    else if(stop)drawPlatformBoard(ctx,stop,ratio);
    else {ctx.scale(span,span);drawCentralLines(ctx,0,0,s.text,ratio);}
    ctx.restore();return;
   }
   if(s.caption){
    // Canvas cells are wide for fascia. Correct the narrow projecting plate's
    // aspect in texture space rather than stretching the finished typography.
    const xScale=(256/48)/(s.s[0]/s.s[1]),maxWidth=230/xScale;
    ctx.save();ctx.translate(x+128,y);ctx.scale(xScale,1);
    const words=s.text.split(' ');
    if(!s.frontage&&s.text.length>9&&words.length>1){
     const split=Math.ceil(words.length/2);ctx.font='bold 12px Arial';
     ctx.fillText(words.slice(0,split).join(' '),0,12,maxWidth);ctx.fillText(words.slice(split).join(' '),0,25,maxWidth);
    }else{
     ctx.font='bold 23px Arial';
     const measured=ctx.measureText(s.text).width;
     if(measured>maxWidth)ctx.font=`bold ${Math.max(10,23*maxWidth/measured)}px Arial`;
     ctx.fillText(s.text,0,19,maxWidth);
    }
    ctx.font='bold 9px Arial';ctx.fillText(s.caption,0,38,maxWidth);ctx.restore();
   }else if(s.brand||span!==1||!paintGenericFasciaText(ctx,x,y,s.text,s.s[0],s.s[1])){
    ctx.fillText(s.text,x+128,y+24,240);
   }
   if(s.text==='TIRANË'){ctx.globalAlpha=.16;for(let k=0;k<8;k++)ctx.fillRect(x+k*32,y+35,18,13);ctx.globalAlpha=1;}
}

function paintBrand(ctx:CanvasRenderingContext2D,sign:Sign,reference:SignReference,image:HTMLImageElement,x:number,y:number,span:number){
     const [sx,sy,sw,sh]=reference.crop??[0,0,image.naturalWidth,image.naturalHeight];
     if(!sw||!sh)return;
     ctx.save();ctx.scale(span,span);
     ctx.fillStyle=reference.background;ctx.fillRect(x,y,256,48);
     const physicalRatio=sign.s[0]/sign.s[1],ratio=(sw/sh)*256/48/physicalRatio;
     const h=Math.min(40,232/ratio),w=h*ratio;
     if(('keepName' in reference&&reference.keepName)||(sign.arcade&&sw/sh<2.25&&physicalRatio>6)){
      const iw=Math.min(48,w),ih=iw/ratio;
      ctx.save();
      ctx.drawImage(image,sx,sy,sw,sh,x+15,y+24-ih/2,iw,ih);
      ctx.fillStyle=reference.foreground;ctx.font='bold 25px Arial';ctx.textAlign='left';ctx.textBaseline='middle';
      ctx.fillText(sign.text,x+28+iw,y+24,205-iw);
      ctx.restore();
     }else ctx.drawImage(image,sx,sy,sw,sh,x+(256-w)/2,y+(48-h)/2,w,h);
     ctx.restore();
}

function paintNearby(ctx:CanvasRenderingContext2D,sign:Sign){
 if(sign.brand){
  const ref=signReferenceFor(sign.text);
  const image=ref&&peekBrandArtwork(ref.logo);
  if(!ref||!image)return false;
  paintBrand(ctx,sign,ref,image,0,0,1);
 }else paintSign(ctx,sign,0,0,1);
 return true;
}

/** Three standard geometry draws, one optional parasol batch and a sign-atlas draw. Packaged brand artwork
 * updates the shared atlas asynchronously. Nearest objects win. */
export class StreetLifeLayer {
 readonly seats:PublicSeat[]=[];
 readonly group=new T.Group();
 private projecting?:ProjectingSigns;
 private windows?:ShopWindowLayer;
 private lettering?:ShopLettering;
 private counters?:CoffeeCounterLayer;
 private tradeSigns?:TradeSignLayer;
 private shopPaving?:ShopPavingLayer;
 private outdoorCafes?:OutdoorCafeLayer;
 private west?:ReturnType<typeof createWestTerrace>;
 // Share the existing streaming/visibility pass, never scan the POI archive from the HUD.
 private doors:BusinessDoor[]=[];
 nearestBusiness(point:Point,best?:BusinessDoor){
  if(this.dead)return best;
  let distance=best?doorDistance(best,point):Infinity;
  for(const door of this.doors){
   const d=doorDistance(door,point);
   if(d<distance){distance=d;best=door;}
  }
  return best;
 }
 private disposed=false;private dead=false;private last=-Infinity;
 private near:(p:Point,r:number,n:number)=>Model[];
 private nearTodi?:(p:Point,r:number,n:number)=>Model[];
 private nearArterial?:(p:Point,r:number,n:number)=>Model[];
 private closeSigns?:CloseShopSigns;
 private readonly commitBatch:typeof uploadRetailBatch;
 private signSpill?:T.InstancedBufferAttribute;
 private shelterGlass?:T.InstancedBufferAttribute;
 private surfaces?:ReturnType<typeof transitFinish>;
 private meshes=new Map<string,T.InstancedMesh>();
 private labels:T.InstancedMesh;private atlas:T.CanvasTexture;
 private dummy=new T.Object3D();private parent=new T.Object3D();private color=new T.Color();
 private columns=8;private rows=1;
 private readonly cells:ReturnType<typeof signSlots>['cells'];
 private posters:ReturnType<typeof billboardAtlas>;
 private brandRequests=new Map<string,()=>void>();private requestedBrands=new Set<string>();
 private awning?:T.InstancedMesh;
 private cloth?:ShopAwnings;
 private surface?:T.InstancedMesh;private surfaceMap?:T.Texture;private surfacePhoto?:T.Texture[];private surfaceRequested=false;
 private material:T.MeshStandardMaterial;private glassMaterial:T.MeshStandardMaterial;private signMaterial:T.MeshStandardMaterial;
 constructor(data:Data=STREET_LIFE,options:StreetDetailOptions&{paving?:PavingSource;streetGlassWeather?:StreetGlassWeather}={},private labelsOnly=false,tradesOnly=false,regionalMarkets?:ReadonlyMap<string,number>){
  const changes=options.careerDetail?new RetailChanges():undefined;
  this.commitBatch=changes?changes.commit.bind(changes):uploadRetailBatch;
  this.group.name='Tirana:mapped-storefronts-stops-and-fuel';
  const blocked=options.track?ribbonExclusion(options.track):null;
  const models:Model[]=[],todiConnectors:Model[]=[];
  if(!labelsOnly&&!tradesOnly&&data===STREET_LIFE){this.projecting=new ProjectingSigns();this.group.add(this.projecting.mesh);this.tradeSigns=new TradeSignLayer();this.group.add(this.tradeSigns.group);}
  let authoredEntrances=0,regionalMarketCount=0,foodWindows=0;
  let counters:Map<string,Counter>|undefined;
  // Keep the source registry immutable; only the one shared full renderer
  // mounts the reviewed public façade/terrace interpretations.
  const baseStores=data===STREET_LIFE?reviewedRetailSites(boulevardStorefronts(tradesOnly||labelsOnly?data.storefronts:[...data.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES])):data.storefronts;
  const stores=data===STREET_LIFE&&!labelsOnly&&!tradesOnly?[...baseStores,...reviewedPetroFrontage(WORLD,baseStores),...nineShops(),...kavajeShops()]:baseStores;
  if(!labelsOnly&&!tradesOnly&&data===STREET_LIFE){
   if(!blocked?.(TOWER_SUSHI.x,TOWER_SUSHI.z,TOWER_SUSHI.width)){
    const restaurant:Model=buildStreetModel(TOWER_SUSHI,'storefront');
    restaurant.display=windowPlan(TOWER_SUSHI,restaurant.parts,{tile:2,flip:false});
    models.push(restaurant);
   }
   const clearCafe=(point:Point,pad:number)=>pointInUrbanBounds(point,pad)&&clearStreetPoint(point,pad);
   const avoidCafe=(x:number,z:number,pad:number)=>data.stops.some(site=>Math.hypot(x-site.x,z-site.z)<pad+1.3)||MAPPED_TREES.some(tree=>Math.hypot(x-tree.x,z-tree.z)<pad+.45);
   const candidates=stores.filter(s=>pointInUrbanBounds(s,4)&&(!blocked||!blocked(s.x,s.z,Math.max(4,s.width))));
   const clearance=terraceClearance(candidates,reviewedRetailSites([...ARTERIAL_FRONTAGES,...LOCAL_SHOPS]),
    reviewedRetailSites(NEIGHBOURHOOD.storefronts));
   const avoidTable=(x:number,z:number,r:number)=>avoidCafe(x,z,r)||clearance.blocked(x,z,r);
   const artisti=candidates.find(isArtistiTerraceSite);
   const generic=(useArtisti:boolean)=>cafeTerraceSites(useArtisti?candidates.filter(s=>s!==artisti):candidates,{
    clear:clearCafe,blocked:blocked??undefined,avoid:avoidTable,walks:WORLD.roads
   });
   let terraces=generic(Boolean(artisti));
   const authored=artistiTerraceModel(WORLD,artisti,{clear:clearCafe,blocked:blocked??undefined,
    avoid:(x,z,pad)=>avoidCafe(x,z,pad)||terraces.some(t=>Math.hypot(x-t.x,z-t.z)<pad+t.radius)});
   if(authored)models.push(authored);
   else if(artisti)terraces=generic(false);
   models.push(...mottaGardenModels(WORLD,{clear:clearCafe,blocked:blocked??undefined,
    avoid:(x,z,pad)=>avoidCafe(x,z,pad)||terraces.some(t=>Math.hypot(x-t.x,z-t.z)<pad+t.radius)}));
   const todiOccupied=[...stores,...ARTERIAL_FRONTAGES,...LOCAL_SHOPS,...NEIGHBOURHOOD.storefronts];
   const todi=todiVenues(NEIGHBOURHOOD,todiOccupied,{
    clear:clearCafe,blocked,avoid:(x,z,pad)=>avoidCafe(x,z,pad)||terraces.some(t=>Math.hypot(x-t.x,z-t.z)<pad+t.radius)
   }).filter(m=>pointInUrbanBounds(m,5));
   for(const venue of todi){
    const model:Model=venue;
    if(options.careerDetail&&venue.key==='wash')
     model.portal=businessDoor({...venue,kind:'car_wash',street:'Rruga Todi Shkurti'},undefined);
    models.push(model);
   }
   todiConnectors.push(...todiGrandConnectors(NEIGHBOURHOOD,todiOccupied,todi.find(m=>m.key==='shard'),
    NEIGHBOURHOOD.storefronts.find(s=>kingsTrim(s)!==null),blocked).filter(m=>pointInUrbanBounds(m,5)));
   counters=coffeeCounters(candidates,{
    clear:clearCafe,blocked,walks:WORLD.roads,
    avoid:(x,z,pad)=>avoidCafe(x,z,pad)||curbConflict(x,z,pad)||terraces.some(t=>Math.hypot(x-t.x,z-t.z)<pad+t.radius)
   });
   if(counters.size){
    this.counters=new CoffeeCounterLayer();
    this.group.add(this.counters.group);
   }
   const queue=[...counters.values()];
   // Baked rows predate some courtyard shells and moved shop entrances.
   // Check the active world again when the shared scene is created.
   const usable=(t:{x:number;z:number;radius:number})=>clearCafe(t,t.radius)&&!avoidTable(t.x,t.z,t.radius);
   const extra=districtTerraces(blocked,terraces,queue,clearance.matches).filter(usable);
   const seating=[...terraces,...extra];
   seating.push(...courtyardTerraces(blocked,seating,queue).filter(usable));
   const paving=this.shopPaving=new ShopPavingLayer(blocked,(x,z)=>
    seating.some(t=>Math.hypot(x-t.x,z-t.z)<t.radius+.32)||
    queue.some(t=>Math.hypot(x-t.x,z-t.z)<1.78),
    options.careerDetail&&options.streetGlassWeather?{weather:options.streetGlassWeather,fronts:reviewedRetailSites(todiOccupied)}:undefined);
   this.outdoorCafes=new OutdoorCafeLayer(seating.map(t=>({...t,deckLevel:paving.support(t),underAwning:clearance.underAwning(t)})),true);
   this.group.add(this.outdoorCafes.group,this.shopPaving.mesh);
  }
  for(const [key,type] of [['storefronts','storefront'],['stops','stop'],['fuel','fuel'],['advertising','advertising']] as const)
   for(const s of key==='storefronts'?stores:data[key]){
    if(!pointInUrbanBounds(s,4)||(blocked&&blocked(s.x,s.z,Math.max(4,'width' in s?Number(s.width):0))))continue;
    if(type==='storefront'&&s.id===BAR_WEST_ID&&(this.labelsOnly||tradesOnly))continue;
    const regionalMarketWidth=this.labelsOnly&&type==='storefront'&&!('wallPlaque' in s&&s.wallPlaque)?regionalMarkets?.get(s.id):undefined;
    const store=type==='storefront' ? s as Storefront & {model?:string} : undefined;
    if(regionalMarketWidth){
     const market:Model=regionalMarketFrontage(s,regionalMarketWidth);
     if (store) {
       market.display=windowPlan(store,market.parts);
       if(options.careerDetail)market.site=store;
       finishShop(store,market);
     }
     models.push(market);
     regionalMarketCount++;
     continue;
    }
    const source=type==='storefront'&&this.outdoorCafes&&(sourceTerrace(s)||reviewedCafeAwning(s))?{...s,terrace:false}:s;
    const model:Model=buildStreetModel(type==='advertising'?referencedAdvertising(s,data.storefronts):source,tradesOnly&&type==='storefront'?'store-detail':type);
    if(type==='stop'&&options.paving)model.mount=stopMount(model,options.paving);
    if(type==='stop'&&'shelter' in s&&s.shelter&&'bench' in s&&s.bench){
      const {x,z,yaw}=model;
      model.seat={id:Number(s.id.split('/')[1]),x:x-.84*Math.sin(yaw),y:groundHeight(x,z)+.12+.5925,
        z:z-.84*Math.cos(yaw),yaw,shelter:true};
    }
    const isEntrance=type==='storefront'&&'facadeEntrance' in s&&s.facadeEntrance===true;
    if(isEntrance)authoredEntrances++;
    if (store && !isEntrance && !store.wallPlaque) {
      if (this.tradeSigns) {
        if(store.id===LAGUNA_BOULEVARD_ID){
          // Only this kiosk owns these service openings. Keep the generic
          // full-height door trim off its counter and use the dessert room.
          model.display=windowPlan(store,model.parts,{tile:5,flip:false});
        }else model.display=options.careerDetail?careerWindowPlan(store,model.parts):windowPlan(store,model.parts);
        if(model.display&&store.id!==LAGUNA_BOULEVARD_ID) {
          model.trim=store.lowGallery?[]:shopTrim(store,model.display,model.parts);
          if(model.display.tile<=5){
            foodWindows++;
            model.counter=counters?.get(store.id);
            model.trim.push(...counterTrim(store,model.display,model.counter));
          }
        }
      }
      if(this.tradeSigns&&store.street&&!store.lowGallery){
        const detail=centralTrim(store,model.parts,options.careerDetail);
        if(detail.length)(model.trim??=[]).push(...detail);
      }
      if (regionalMarkets && store.model &&
          !['greengrocer','supermarket','convenience','marketplace'].includes(store.shop||store.kind)) {
        model.kit={name:store.model,width:store.width};
        model.display=windowPlan(store);
      }
    }
    if(this.labelsOnly&&!isEntrance&&!store?.wallPlaque){
     // The neighbourhood renderer keeps its existing fascia and trade models.
     for(const sign of model.signs)sign.p[2]=Math.max(.238,sign.p[2]);
     const kings=store&&kingsTrim(store);
     model.parts=kings?.parts??[];
     if(kings)model.signs=kings.signs;
    }
    if(store&&store.id===BAR_WEST_ID&&model.signs[0]?.westMark){
     // Opt only West's two existing panes into the café atlas. Do not add a
     // second café kit, board, terrace, trim or generic counter to this bay.
     if(this.tradeSigns)model.display=windowPlan({
      id:store.id,buildingId:store.buildingId,kind:'cafe',width:store.width
     },model.parts);
    }else if(type==='storefront'&&!tradesOnly&&!isEntrance&&!store?.wallPlaque){
     if(this.tradeSigns&&!store?.lowGallery)model.tradeSign=tradeSignFor(s,model.signs[0])??undefined;
     for(const face of model.signs)if(!face.todiMark)Object.assign(face,localFoodSign(s,face)??mappedBusinessFascia(s,face));
     const board=storefrontBoard(s);
     if(board){model.parts.push(...board.parts);model.signs.push(...board.signs);}
    }
    if(store&&!store.wallPlaque&&!this.labelsOnly&&!tradesOnly)model.cover=awningPlan(model,store);
    if(this.tradeSigns&&store&&!store.wallPlaque&&!isEntrance)finishNineShop(store,model);
    if(store&&!tradesOnly&&!store.wallPlaque&&!isEntrance)finishShop(store,model,this.labelsOnly);
    if(this.projecting&&store&&!store.wallPlaque&&!store.lowGallery&&!model.tradeSign&&store.id!==LAGUNA_BOULEVARD_ID&&store.id!==BAR_WEST_ID)
      model.projecting=projectingSign(store,model.display,!!model.cover);
    if(options.careerDetail&&this.tradeSigns&&store?.kind==='car_wash'&&Number.isFinite(store.hostHeight))
      model.portal=businessDoor(store,undefined);
    if(options.careerDetail && model.display && store && store.id!==BAR_WEST_ID && store.id!==LAGUNA_BOULEVARD_ID)
      model.site=store;
    models.push(model);
   }
  // Mount exactly once, through existing atlas and frame batches in both games.
  // Trade-only and labels-only overlays cannot duplicate these boards.
  const reviewedFronts=data===STREET_LIFE&&!tradesOnly&&!this.labelsOnly
   ?reviewedMyslymModels(WORLD,[...stores,...ARTERIAL_FRONTAGES,...LOCAL_SHOPS],blocked).filter(s=>pointInUrbanBounds(s,4)):[];
  models.push(...reviewedFronts);
  if(data===STREET_LIFE&&!tradesOnly&&!this.labelsOnly)
   models.push(...facadeBillboardModels(WORLD,data.advertising,blocked).filter(s=>pointInUrbanBounds(s,4)));
  if(this.tradeSigns&&!stores.some(site=>site.id==='node/2608288886'||site.id==='commercial-frontage/node/2608288886')){
   const flora=floraWallSign(WORLD);
   if(flora&&pointInUrbanBounds(flora,4)&&(!blocked||!blocked(flora.x,flora.z,4)))models.push(flora);
  }
  // These verified-host slots use the same batches, but a small independent
  // nearby allowance means a busy junction cannot hide original stores.
  const arterial=(data===STREET_LIFE&&!tradesOnly&&!this.labelsOnly?reviewedRetailSites(ARTERIAL_FRONTAGES.concat(LOCAL_SHOPS)):[])
   .filter(s=>pointInUrbanBounds(s,4)&&(!blocked||!blocked(s.x,s.z,Math.max(4,s.width))))
   .map(s=>{
     const model:Model=arterialFrontageModel(s);
     model.cover=awningPlan(model,s);
     finishShop(s,model);
     if(options.careerDetail && model.display){
       model.site=s;
       // Arterial kits arrive with their own plan. Preserve the panes and
       // door, and opt in only the pastry engraving used on primary fronts.
       if(s.kind==='pastry')model.display.etching=careerWindowPlan(s,model.parts)?.etching;
     }
     return model;
   });
  for(const model of models){
    if(model.type==='todi-venue'||model.type==='cafe-outdoor')model.cover=awningPlan(model);
  }
  if(models.some(m=>m.cover)||arterial.some(m=>m.cover))this.cloth=new ShopAwnings(this.group);
  if (this.tradeSigns || regionalMarkets) {
    this.windows=new ShopWindowLayer(regionalMarkets?48:96,options.careerDetail?options.streetGlassWeather:undefined,options.careerDetail);
    this.lettering=new ShopLettering();
    this.group.add(this.windows.mesh,this.lettering.mesh);
  }
  const signs:Sign[]=[],signIndex=new Map<string,number>();
  for(const sign of [...models,...arterial].flatMap<Sign>(m=>m.signs)){
   sign.brand=sign.plain?undefined:signReferenceFor(sign.text)?.id;
   const key=JSON.stringify([sign.text,sign.platform,sign.arcade,sign.observed?.id,sign.fitted,sign.todiMark,sign.westMark,sign.busMark,sign.caption,sign.plain,sign.frontage,sign.bg,sign.fg,Math.round(sign.s[0]/sign.s[1]*10)]);
   if(!signIndex.has(key)){signIndex.set(key,signs.length);signs.push(sign);}
   sign.atlas=signIndex.get(key)!;
  }
  // The full neighbourhood has more than 1,300 unique boards: eight columns
  // exceeded 4096 pixels vertically and could disappear on mobile GPUs.
  const {columns}=fasciaAtlasLayout(signs.length);
  const {cells,rows}=signSlots(signs,columns);
  this.cells=cells;
  const cellHeight=Math.min(48,Math.floor(4096/rows));
  this.columns=columns;this.rows=rows;
  // Citywide labels use 192 physical pixels per slot (256 logical units).
  // This avoids a 4096-wide mobile texture while keeping the existing UV packing.
  const cellWidth=192;
  const posterFaces=models.filter(m=>m.type==='facade-billboard'||m.type==='advertising').flatMap(m=>m.signs);
  this.posters=billboardAtlas(posterFaces,this.columns*cellWidth,this.rows*cellHeight);
  const canvas=document.createElement('canvas');canvas.width=this.posters.width;canvas.height=this.posters.height;
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Street sign canvas unavailable');
  paintBillboards(ctx,this.posters);
  ctx.scale(cellWidth/256,cellHeight/48);
  signs.forEach((s,i)=>{
   const {slot,span}=cells[i];
   const x=(slot%columns)*256,y=Math.floor(slot/columns)*48;
   paintSign(ctx,s,x,y,span);
  });
  this.atlas=new T.CanvasTexture(canvas);this.atlas.colorSpace=T.SRGBColorSpace;this.atlas.anisotropy=2;
  const usedBrands=new Set(signs.map(s=>s.brand).filter(Boolean));
  for(const reference of SIGN_REFERENCES.filter(r=>usedBrands.has(r.id))){
   this.brandRequests.set(reference.id,()=>{void loadBrandArtwork(reference.logo).then(image=>{
    if(this.dead||!image)return;
    signs.forEach((sign,i)=>{
     if(sign.brand!==reference.id)return;
     const {slot,span}=cells[i];
     const x=(slot%columns)*256/span,y=Math.floor(slot/columns)*48/span;
     paintBrand(ctx,sign,reference,image,x,y,span);
    });
    this.atlas.needsUpdate=true;
   });});
  }
  this.material=new T.MeshStandardMaterial({color:0xffffff,roughness:.66,metalness:.15});
  this.glassMaterial=new T.MeshStandardMaterial({color:0xffffff,roughness:.12,metalness:.18,transparent:true,opacity:.43,depthWrite:false});
  this.glassMaterial.userData.environmentLight='business';
  this.glassMaterial.userData.nightIntensity=.42;
  // Existing budgets plus up to 12 verified-source fronts x 24 boxes.
  const boxExtra=(arterial.length?12*24:0)+todiConnectors.reduce((sum,m)=>sum+m.parts.length,0);
  const capacity=retailCapacity([...models,...todiConnectors],arterial,this.labelsOnly);
  for(const shape of this.labelsOnly?(authoredEntrances?['box']:models.some(m=>m.parts.length>0)?['box']:[]):['box','glass','cylinder',...(models.some(model=>model.parts.some(p=>p.shape==='cone'))?['cone']:[])]){
   const geo=shape==='cylinder'?new T.CylinderGeometry(1,1,1,8):shape==='cone'?new T.ConeGeometry(1,1,8):new T.BoxGeometry(1,1,1);
   const limit=this.labelsOnly?(authoredEntrances||regionalMarketCount?48*24:48):6720+(shape==='box'?boxExtra:0);
   const mesh=new T.InstancedMesh(geo,shape==='glass'?this.glassMaterial:this.material,capacity(shape,limit));
   if(shape==='glass'&&data.stops.length)this.shelterGlass=shelterGlazing(this.glassMaterial,mesh);
   if(shape==='box'&&data.stops.length&&!labelsOnly){
    this.surfaces=transitFinish(mesh,this.material);
    if(options.careerDetail)this.signSpill=installSignSpill(mesh,this.surfaces.material);
   }
   mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.castShadow=true;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);this.meshes.set(shape,mesh);this.group.add(mesh);
  }
  if(models.some(model=>model.parts.some(p=>p.awningGlow))){
   // Reuse the original strip dimensions and daylight base; no point/spot light or shadow pass.
   const material=new T.MeshStandardMaterial({color:0xffffff,roughness:.66,metalness:.15,
     emissive:0xffe2b4,emissiveIntensity:0});
   material.userData.environmentLight='business';
   material.userData.nightIntensity=.78;
   this.awning=new T.InstancedMesh(new T.BoxGeometry(1,1,1),material,64);
   this.awning.name='Tirana · close storefront awning strips';
   this.awning.count=0;this.awning.frustumCulled=false;this.awning.receiveShadow=true;
   this.awning.instanceMatrix.setUsage(T.DynamicDrawUsage);this.group.add(this.awning);
  }
  this.signMaterial=new T.MeshStandardMaterial({map:this.atlas,roughness:.7,emissiveMap:this.atlas,emissive:0xffffff,emissiveIntensity:options.careerDetail?0:.18,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  this.signMaterial.userData.environmentLight='business';
  this.signMaterial.userData.nightIntensity=1.4;
  if(options.careerDetail)this.closeSigns=new CloseShopSigns(384);
  this.signMaterial.onBeforeCompile=options.careerDetail?shader=>careerSignFace(shader,this.closeSigns!.texture):shader=>{
   shader.vertexShader='attribute vec4 instanceAtlas; attribute float instanceShopPower; varying float vShopPower;\n'+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nvShopPower=instanceShopPower;\n#ifdef USE_MAP\nvMapUv=vMapUv*instanceAtlas.zw+instanceAtlas.xy;\n#endif\n#ifdef USE_EMISSIVEMAP\nvEmissiveMapUv=vEmissiveMapUv*instanceAtlas.zw+instanceAtlas.xy;\n#endif');
   shader.fragmentShader='varying float vShopPower;\n'+shader.fragmentShader.replace(
    '#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=vShopPower;');
  };
  this.signMaterial.customProgramCacheKey=()=>options.careerDetail?'tirana-career-signs-v2':'tirana-street-atlas-v2';
  const geometry=new T.PlaneGeometry(1,1);geometry.setAttribute('instanceAtlas',new T.InstancedBufferAttribute(new Float32Array(384*4),4).setUsage(T.DynamicDrawUsage));
  if(this.closeSigns)geometry.setAttribute('instanceNearRow',this.closeSigns.row);
  const fields=options.careerDetail?2:1;
  geometry.setAttribute('instanceShopPower',new T.InstancedBufferAttribute(new Float32Array(384*fields),fields).setUsage(T.DynamicDrawUsage));
  this.labels=new T.InstancedMesh(geometry,this.signMaterial,384);this.labels.count=0;this.labels.frustumCulled=false;this.labels.instanceMatrix.setUsage(T.DynamicDrawUsage);this.group.add(this.labels);
  this.near=nearbyIndex(models);if(arterial.length)this.nearArterial=nearbyIndex(arterial);
  if(todiConnectors.length)this.nearTodi=nearbyIndex(todiConnectors);
  this.group.userData={coffeeCounters:counters?.size??0,foodWindows,arterialFrontages:arterial.length,reviewedFrontages:reviewedFronts.length,storefronts:stores.length,stops:data.stops.length,fuel:data.fuel.length,authoredEntrances,regionalMarketCount,facadeBillboards:models.filter(m=>m.type==='facade-billboard').map(m=>FACADE_BILLBOARD_PROVENANCE.find(p=>p.id===m.id)),accuracy:'OSM locations and names; original approximate exteriors. Advertising locations authored.'};
 }
 private requestSurface(){
  if(this.surfaceRequested)return;this.surfaceRequested=true;
  const assetRoot='/assets/tirana-streets/materials/';
  const loader=new T.TextureLoader();
  loader.load(assetRoot+'storefront-surfaces.svg',map=>{
   if(this.dead){map.dispose();return;}
   map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;this.surfaceMap=map;
   const geo=new T.PlaneGeometry(1,1);
   geo.setAttribute('instanceSurface',new T.InstancedBufferAttribute(new Float32Array(160),1).setUsage(T.DynamicDrawUsage));
   const mat=new T.MeshStandardMaterial({map,roughness:.64,metalness:.14});
   mat.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float instanceSurface;\n'+shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\nvMapUv = vec2(vMapUv.x * .47 + .015 + instanceSurface * .5, vMapUv.y * .92 + .04);');
    const albedo=this.surfacePhoto?.[0];if(!albedo)return;
    shader.uniforms.frontageAlbedo={value:albedo};
    shader.vertexShader='varying vec2 vFrontagePhoto; varying float vFrontageTile;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvFrontagePhoto=uv; vFrontageTile=instanceSurface;');
    shader.fragmentShader='uniform sampler2D frontageAlbedo; varying vec2 vFrontagePhoto; varying float vFrontageTile;\n'+
      shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
       vec3 scan=texture2D(frontageAlbedo,vFrontagePhoto).rgb;
       // Photograph is mineral plaster on the plinth. A smaller neutral
       // contribution gives the painted shutter grain without calling it a metal scan.
       float plaster=step(.5,vFrontageTile);
       vec3 tone=mix(vec3(.84)+scan*.24, min(vec3(1.3),scan*1.72),plaster);
       diffuseColor.rgb*=tone;
      `).replace('#include <roughnessmap_fragment>',
       '#include <roughnessmap_fragment>\nroughnessFactor*=mix(.77,1.,step(.5,vFrontageTile));');
   };
   mat.customProgramCacheKey=()=>this.surfacePhoto?'tirana-retail-pbr-v1':'tirana-retail-surface-v1';
   this.surface=new T.InstancedMesh(geo,mat,160);this.surface.count=0;this.surface.frustumCulled=false;
   this.surface.receiveShadow=true;this.surface.castShadow=false;this.surface.instanceMatrix.setUsage(T.DynamicDrawUsage);
   this.group.add(this.surface);
   this.last=-Infinity;
   // Enable the licensed PBR scan, never partially reusing a mismatched set.
   void Promise.allSettled(['diff','nor_gl','rough'].map(role=>loader.loadAsync(assetRoot+'storefront-plastered-wall-'+role+'.webp'))).then(results=>{
    const maps=results.flatMap(result=>result.status==='fulfilled'?[result.value]:[]);
    if(this.dead||maps.length!==3){maps.forEach(tex=>tex.dispose());return;}
    const [albedo,normal,roughness]=maps;
    albedo.colorSpace=T.SRGBColorSpace;
    maps.forEach(tex=>{tex.anisotropy=2;});
    this.surfacePhoto=maps;
    mat.normalMap=normal;mat.roughnessMap=roughness;mat.normalScale.set(.19,.19);
    mat.needsUpdate=true;
    this.group.userData.frontageScan='Poly Haven Plastered Wall 02 (CC0)';
   });
  },undefined,()=>{if(!this.dead)this.group.userData.surfaceFallback=true;});
 }
 private retailMinute?:number;
 private minuteFraction=0;
 setRetailTime(hour:number,weekday=2){
  this.retailMinute=weekMinute(hour,weekday);
  this.minuteFraction=hour*60-Math.floor(hour*60);
 }
 // Raised logos use the same atmosphere level as the atlas, including the
 // first frame after streaming and the shutter movement on scheduled shops.
 signBacklight(id:string){
  const open=shopOpen(id,this.retailMinute);
  return this.signMaterial.emissiveIntensity*signPower(open,shutterTravel(id,this.retailMinute,open,this.minuteFraction));
 }
 // The atmosphere's bounded discovery pass may not see this streamed atlas
 // before the first Career frame. Apply its existing light envelope directly
 // to the already-owned sign material, after the current weather is sampled.
 setCareerSignLight(environment:{night?:number;daylight?:number;hour?:number}){
  if(!this.closeSigns||this.dead)return;
  this.signMaterial.emissiveIntensity=urbanLightLevel(environment,'business')*this.signMaterial.userData.nightIntensity;
 }
 setNightRetail(){
  if(this.projecting)this.projecting.mesh.material.emissiveIntensity=.92;
  this.windows?.setNightRetail();
  this.lettering?.setNightRetail();
  this.counters?.setNightRetail();
  this.tradeSigns?.setNightRetail();
  // Racing Night Boulevard has no CinematicAtmosphere material registry.
  // Apply its early-evening look once on the track-owned scenery instance.
  this.signMaterial.emissiveIntensity=this.signMaterial.userData.nightIntensity;
  this.glassMaterial.emissive.set('#ffe2b4');
  this.glassMaterial.emissiveIntensity=this.glassMaterial.userData.nightIntensity;
  const awning=this.awning?.material;
  if(awning instanceof T.MeshStandardMaterial)awning.emissiveIntensity=awning.userData.nightIntensity;
 }
 update(seconds:number,viewer?:Point,battery=false,force=false,loadedKits?:ReadonlyMap<string,unknown>){
  this.counters?.time(seconds);
  this.outdoorCafes?.time(seconds);
  if(this.dead||!viewer||(!force&&seconds>=this.last&&seconds-this.last<.2))return;this.last=seconds;
  const selected=this.near(viewer,battery?100:185,this.labelsOnly?(battery?24:48):(battery?40:96));
   if(this.nearArterial)selected.push(...this.nearArterial(viewer,battery?76:145,battery?4:12));
   if(this.nearTodi)selected.push(...this.nearTodi(viewer,battery?45:70,22));
  this.closeSigns?.begin();
  this.projecting?.begin();
  this.windows?.begin();
  this.doors.length=0;
  this.lettering?.begin();
  this.counters?.begin(seconds,battery);
  this.tradeSigns?.begin();this.outdoorCafes?.update(viewer,battery,this.retailMinute);
  this.shopPaving?.update(viewer,battery,this.retailMinute,this.minuteFraction);
  this.meshes.forEach(m=>m.count=0);this.labels.count=0;
  if(this.surface)this.surface.count=0;
  if(this.awning)this.awning.count=0;
  this.cloth?.begin();
  const power=this.labels.geometry.getAttribute('instanceShopPower') as T.InstancedBufferAttribute;
  const uv=this.labels.geometry.getAttribute('instanceAtlas') as T.InstancedBufferAttribute;
  if(this.west)this.west.visible=false;
  this.seats.length=0;
  for(const model of selected){
   const distance=Math.hypot(model.x-viewer.x,model.z-viewer.z);
   const base=groundHeight(model.x,model.z)+.12;
   const height=model.mount?.(base)??base;
   if(model.seat){
    model.seat.y=height+.5925;
    this.seats.push(model.seat);
   }
   this.parent.position.set(model.x,height,model.z);this.parent.rotation.set(0,model.yaw,0);this.parent.updateMatrix();
   const business=power.itemSize===2&&model.type!=='stop'&&model.type!=='advertising'&&model.type!=='facade-billboard';
   const open=model.display||model.portal||business?shopOpen(model.id,this.retailMinute):undefined;
   const travel=shutterTravel(model.id,this.retailMinute,open,this.minuteFraction);
   const backlight=signPower(open,travel);
   if(this.signSpill)model.spill=business&&model.signs.length?backlight*T.MathUtils.clamp(((battery?28:52)-distance)/8,0,1):0;
   if(model.portal&&distance<12&&open!==false&&travel===0)this.doors.push(model.portal);
   if(model.counter&&open!==false)this.counters?.add(model.counter,this.parent.matrix,distance,battery);
   if(model.display && (!model.kit || loadedKits?.has(model.kit.name))){
    if(model.site && distance<12 && open!==false && travel===0){
     const door=businessDoor(model.site,model.display,model.kit?model.kit.width/4:1);
     if(door)this.doors.push(door);
    }
    // Blender inserts follow NeighbourhoodLayer's ground transform and scale.
    if(model.kit){
     this.parent.position.y=.12;
     this.parent.scale.x=model.kit.width/4;
     this.parent.updateMatrix();
    }
    if(model.projecting)this.projecting?.add(model.projecting,this.parent.matrix,distance,battery,open);
    this.windows?.add(model.display,this.parent.matrix,distance,battery,open,travel);
    this.lettering?.add(model.id,model.display,this.parent.matrix,distance,battery,open);
    if(model.kit){
     this.parent.position.y=height;
     this.parent.scale.x=1;
     this.parent.updateMatrix();
    }
   }
   const custom=!!(model.tradeSign&&this.tradeSigns?.add(model.tradeSign,this.parent.matrix,distance,battery));
   const westClose=model.id===BAR_WEST_ID&&model.signs[0]?.westMark&&
    distance<(battery?29:54);
   if(westClose){
    if(!this.west){this.west=createWestTerrace();this.group.add(this.west);}
    this.west.position.copy(this.parent.position);
    this.west.rotation.y=model.yaw;
    this.west.visible=true;
   }
   if(model.cover&&this.cloth){
    model.clothVisible=distance<(battery?38:83)
      &&this.cloth.add(model.cover.spans,this.parent.matrix,battery);
   }
   for(const p of model.parts){
    if(model.clothVisible&&model.cover?.replace.has(p))continue;
    if(westClose&&p.westFurniture)continue;
    if(custom&&p.barberFallback)continue;
    if(p.surface!==undefined){
     if(distance>(battery?37:68))continue;
     if(!this.surface){this.requestSurface();continue;}
     if(this.surface.count>=(battery?64:160))continue;
     const n=this.surface.count++;
     this.dummy.position.fromArray(p.p);this.dummy.scale.fromArray(p.s);this.dummy.rotation.set(0,0,0);this.dummy.updateMatrix();
     this.surface.setMatrixAt(n,this.dummy.matrix.premultiply(this.parent.matrix));
     this.surface.setColorAt(n,this.color.setHex(p.color));
     (this.surface.geometry.getAttribute('instanceSurface') as T.InstancedBufferAttribute).setX(n,p.surface);
     continue;
    }
    const closeAwning=this.awning&&p.awningGlow&&(!business||open!==false)&&this.awning.count<(battery?24:64)&&
      distance<(battery?34:58);
    const mesh=closeAwning?this.awning!:this.meshes.get(p.shape)!;if(mesh.count>=mesh.instanceMatrix.count)continue;
    this.dummy.position.fromArray(p.p);this.dummy.scale.fromArray(p.s);this.dummy.rotation.set(p.pitch||0,0,0);this.dummy.updateMatrix();
    if(p.shape==='glass')this.shelterGlass?.setX(mesh.count,model.type==='stop'?1:0);
    if(p.shape==='box'&&!closeAwning&&this.surfaces){
      this.surfaces.tags.setX(mesh.count,finish[p.transitFinish??'plain']);
      if(this.signSpill)setSignSpill(this.signSpill,mesh.count,p,model.spill?model.signs[0]:undefined,model.spill??0);
    }
    mesh.setMatrixAt(mesh.count,this.dummy.matrix.premultiply(this.parent.matrix));mesh.setColorAt(mesh.count++,this.color.setHex(p.color));
   }
   for(const s of model.signs){
    if(s.brand&&!this.requestedBrands.has(s.brand)){this.requestedBrands.add(s.brand);this.brandRequests.get(s.brand)?.();}
    if(this.labels.count>=384)break;const n=this.labels.count++,a=s.atlas!;
    if(business&&!battery)this.closeSigns?.consider(n,s,distance);
    const tile=s.poster?this.posters.slots.get(s.poster):undefined;
    this.dummy.position.fromArray(s.p);
    // Undo the quarter-turn used for horizontal posters in the strip.
    if(tile?.turned)this.dummy.scale.set(s.s[1],s.s[0],1);
    else this.dummy.scale.fromArray(s.s);
    this.dummy.rotation.set(0,s.yaw,tile?.turned?Math.PI/2:0);this.dummy.updateMatrix();
    this.labels.setMatrixAt(n,this.dummy.matrix.premultiply(this.parent.matrix));
    power.setX(n,s.poster?1:backlight);
    if(power.itemSize===2)power.setY(n,business&&!s.poster?1:0);
    if(tile)uv.setXYZW(n,...tile.uv);
    else {
     const u=this.posters.u/this.columns,v=this.posters.v/this.rows;
     const {slot,span}=this.cells[a];
     const left=slot%this.columns,bottom=1-(Math.floor(slot/this.columns)+.97*span)*v;
     const width=s.diagramX===undefined?span:span/2;
     uv.setXYZW(n,(left+.025*width)*u,bottom,.95*width*u,.94*span*v);
     if(s.diagramX!==undefined&&this.labels.count<this.labels.instanceMatrix.count){
      const map=this.labels.count++;
      this.dummy.position.x=s.diagramX;this.dummy.updateMatrix();
      this.labels.setMatrixAt(map,this.dummy.matrix.premultiply(this.parent.matrix));
      power.setX(map,1);
      if(power.itemSize===2)power.setY(map,0);
      uv.setXYZW(map,(left+1.025*width)*u,bottom,.95*width*u,.94*span*v);
     }
    }
   }
  }
  // Only spend the box capacity left over after every primary frontage.
  // A complete trim set is drawn together or omitted, never a partial door.
  const boxes=this.meshes.get('box');
  if (boxes && this.tradeSigns) {
   let budget=battery?5:14;
   for(const model of selected) {
    if (!budget || !model.trim || Math.hypot(model.x-viewer.x,model.z-viewer.z)>(battery?24:48)) continue;
    if (boxes.count+model.trim.length>boxes.instanceMatrix.count) break;
    this.parent.position.set(model.x,groundHeight(model.x,model.z)+.12,model.z);
    this.parent.rotation.set(0,model.yaw,0);
    this.parent.updateMatrix();
    for(const part of model.trim) {
     if(model.clothVisible&&model.cover?.replace.has(part))continue;
     this.dummy.position.fromArray(part.p);this.dummy.scale.fromArray(part.s);
     this.dummy.rotation.set(part.pitch||0,0,0);this.dummy.updateMatrix();
     this.surfaces?.tags.setX(boxes.count,finish.plain);
     if(this.signSpill)setSignSpill(this.signSpill,boxes.count,part,model.signs[0],model.spill??0);
     boxes.setMatrixAt(boxes.count,this.dummy.matrix.premultiply(this.parent.matrix));
     boxes.setColorAt(boxes.count++,this.color.setHex(part.color));
    }
    budget--;
   }
  }
  this.projecting?.end();
  this.windows?.end();
  this.lettering?.end();
  this.counters?.end();
  this.tradeSigns?.end();
  this.cloth?.end();
  if(this.awning)this.commitBatch(this.awning);
  if(this.surface)this.commitBatch(this.surface,this.surface.geometry.getAttribute('instanceSurface') as T.InstancedBufferAttribute);
  this.meshes.forEach((mesh,shape)=>{
    if(shape==='box'&&this.surfaces&&this.signSpill)this.commitBatch(mesh,this.surfaces.tags,this.signSpill);
    else if(shape==='box'&&this.surfaces)this.commitBatch(mesh,this.surfaces.tags);
    else if(shape==='glass'&&this.shelterGlass)this.commitBatch(mesh,this.shelterGlass);
    else this.commitBatch(mesh);
  });
  if(this.closeSigns){
   this.closeSigns.finish(paintNearby);
   this.commitBatch(this.labels,uv,power,this.closeSigns.row);
  }else this.commitBatch(this.labels,uv,power);
 }
 retire(){this.dead=true;}
 dispose(){if(this.disposed)return;this.disposed=true;this.dead=true;this.closeSigns?.dispose();this.brandRequests.clear();this.requestedBrands.clear();this.group.removeFromParent();this.windows?.dispose();this.lettering?.dispose();this.counters?.dispose();this.tradeSigns?.dispose();this.outdoorCafes?.dispose();this.shopPaving?.dispose();
  this.surfaces?.material.dispose();
  this.projecting?.dispose();
  this.cloth?.dispose();
  if(this.west){
   this.west.geometry.dispose();
   this.west.material.dispose();
   this.west=undefined;
  }
  this.meshes.forEach(m=>{m.dispose();m.geometry.dispose();});this.labels.dispose();this.labels.geometry.dispose();this.material.dispose();this.glassMaterial.dispose();this.signMaterial.dispose();this.atlas.dispose();if(this.surface){this.surface.dispose();this.surface.geometry.dispose();(this.surface.material as T.Material).dispose();}if(this.awning){this.awning.dispose();this.awning.geometry.dispose();(this.awning.material as T.Material).dispose();}this.surfaceMap?.dispose();this.surfacePhoto?.forEach(tex=>tex.dispose());this.group.clear();}
}
