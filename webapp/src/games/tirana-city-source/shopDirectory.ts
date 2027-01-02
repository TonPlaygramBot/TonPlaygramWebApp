import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {withVerifiedNeighbourhoodStorefront} from '../tirana-neighbourhood/verifiedStorefrontAnchors.mjs';
import {STREET_LIFE} from '../tirana-street-life/registry.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../tirana-street-life/additionalCommercialFrontages.mjs';
import {ARTERIAL_FRONTAGES} from '../tirana-street-life/arterialFrontageData.mjs';
import {LOCAL_SHOPS} from '../tirana-street-life/districtShops.mjs';
import {boulevardStorefronts,TOWER_SUSHI} from '../tirana-street-life/boulevardBusinesses.mjs';
import {reviewedPetroFrontage} from '../tirana-street-life/reviewedPetroFrontage.mjs';
import {nineShops,kavajeShops} from '../tirana-street-life/nineShops';
import {reviewedRetailSites} from '../tirana-street-life/reviewedRetailSites.mjs';
import {observedAt} from '../tirana-street-life/ReviewedShopFinish';
import {pointInUrbanBounds} from '../tiranastreets/shared/urbanBounds.mjs';
import {replacesOldPlace} from './BankServiceMap';
import {searchText,type AtlasPlace} from './streetAtlas.mjs';

type Site={id:string;buildingId:string;name:string|null;street?:string;kind:string;shop?:string|null;
  x:number;z:number;yaw:number;width:number;wallPlaque?:boolean};
export type Shop=AtlasPlace & {id:string;retail:string;street?:string;group:string;keywords:string};
export const groups=['Cafés','Food','Markets','Health','Shopping','Services'] as const;
const types=new Map<string,{group:string;keywords:string}>();
function tag(index:number,kinds:string,words:string){
 for(const kind of kinds.split(' '))types.set(kind,{group:groups[index],keywords:words});
}
tag(0,'cafe bar pub coffee tea','cafe kafe kafene bar coffee');
tag(1,'restaurant fast_food food_court','restaurant restorant ushqim food');
tag(1,'bakery pastry confectionery ice_cream','bakery pasticeri furre buke food');
tag(2,'supermarket marketplace convenience general grocery deli','market supermarket groceries ushqimore');
tag(2,'greengrocer','fruta perime produce market');
tag(2,'butcher seafood dairy cheese','market groceries');
tag(3,'pharmacy chemist','farmaci pharmacy');
tag(3,'dentist clinic optician doctors hospital medical_supply','health shendet');
tag(3,'fitness_centre sports_centre','fitness palester');
tag(4,'perfumery','parfum parfumeri');
tag(4,'stationery','kancelari');
tag(4,'sports toys musical_instrument video_games','shopping');
tag(4,'car_parts motorcycle tyres','pjese kembimi auto');
tag(4,'interior_decoration bed lighting electrical bathroom_furnishing doityourself','shtepi');
tag(4,'pet variety_store baby_goods bag fashion_accessories second_hand','shopping');
tag(4,'clothes shoes fashion boutique','fashion veshje shopping');
tag(4,'mobile_phone camera electronics computer telecommunication','electronics telefon celular shopping');
tag(4,'bicycle','bicikleta bicycle');
tag(4,'florist','lule florist');
tag(4,'jewelry jewellery watches gift books retail furniture paint hardware cosmetics appliance houseware','shopping dyqan');
tag(5,'hairdresser beauty','berber parukeri hairdresser salon');
tag(5,'bureau_de_change','exchange kembim valutor');
tag(5,'car_wash','lavazh');
tag(5,'car_repair motorcycle_repair craft_electronics_repair','servis repair');
tag(5,'hotel hostel guest_house','hotel accommodation');
tag(5,'office_notary office_estate_agent office_lawyer office_insurance office_courier office_telecommunication','office');
// These existing mapped public-facing services have their own authored bays.
tag(5,'office_water_utility','office ukt ujesjelles kanalizime water utility');
tag(5,'language_school','language school kurs gjuhe mesim education');
tag(5,'office_travel_agent motorcycle_rental craft_shoemaker craft_watchmaker travel_agency dry_cleaning laundry tailor post_office car_rental photo copyshop shoe_repair','services sherbime');

// The marker belongs to the authored bay. Never manufacture an address by
// borrowing a nearby street, or replace the separate bank and ATM layer.
export function shopDirectory(sites:Site[]){
 const byId=new Map<string,Shop>();
 const tenants=new Set<string>();
 for(const site of sites){
  const type=site.shop||site.kind;
  if(!site.name?.trim()||site.name.length>80||site.wallPlaque||!site.buildingId||
    !pointInUrbanBounds(site,4)||!types.has(type))continue;
  const key=site.id.match(/(?:node|way|relation)\/\d+$/)?.[0]??site.id;
  if(tenants.has(key)||replacesOldPlace(key))continue;
  const style=types.get(type)!;
  const alias=observedAt(site)?.label;
  const name=key==='node/4967210421'&&alias?alias:site.name.trim();
  const street=site.street?.trim()||undefined;
  const keywords=[style.group,style.keywords,type,alias,street].filter(Boolean).join(' ');
  const id='retail:'+key;
  byId.set(id,{id,name,x:site.x,z:site.z,retail:site.id,group:style.group,keywords,street});
  tenants.add(key);
 }
 return {byId,tenants,shops:Array.from(byId.values())};
}

type World=Parameters<typeof reviewedPetroFrontage>[0];
const directories=new WeakMap<World,ReturnType<typeof shopDirectory>>();
export function cityShops(world:World){
 const cached=directories.get(world);
 if(cached)return cached;
 const main=reviewedRetailSites(boulevardStorefronts([...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES]));
 const entries=shopDirectory([...main,...reviewedPetroFrontage(world,main),...nineShops(),...kavajeShops(),TOWER_SUSHI,
  ...reviewedRetailSites(NEIGHBOURHOOD.storefronts).map(withVerifiedNeighbourhoodStorefront),
  ...reviewedRetailSites(ARTERIAL_FRONTAGES.concat(LOCAL_SHOPS))]);
 directories.set(world,entries);
 return entries;
}

export function withShopSearch(places:AtlasPlace[],directory:ReturnType<typeof shopDirectory>){
 const hosts=new Map(directory.shops.filter(p=>p.id.startsWith('retail:way/')).map(p=>['building:'+p.id.slice(11),p]));
 return [...places.filter(p=>{
  if(!p.id)return true;
  if(directory.tenants.has(p.id))return false;
  const shop=hosts.get(p.id);
  return !shop||searchText(shop.name)!==searchText(p.name);
 }),...directory.shops];
}

type Point={x:number;z:number};
type View=Point & {w:number;h:number};
export function shopsInView<P extends Point>(shops:P[],view:View,width:number,avoid:Point[]){
 const scale=view.w/width;
 const midX=view.x+view.w/2,midZ=view.z+view.h/2;
 const distance=(p:Point)=>(p.x-midX)**2+(p.z-midZ)**2;
 const visible=shops.filter(p=>p.x>=view.x&&p.z>=view.z&&p.x<=view.x+view.w&&p.z<=view.z+view.h);
 visible.sort((a,b)=>distance(a)-distance(b));
 const pins:P[]=[];
 for(const p of visible){
  const x=(p.x-view.x)/scale,y=(p.z-view.z)/scale;
  if(x<14||y<14||x>width-14||y>view.h/scale-14||x>width-67&&y<222||
     x<100&&(y<50||y>view.h/scale-55))continue;
  if(avoid.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<scale*26)||
    pins.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<scale*34))continue;
  pins.push(p);
  if(pins.length===18)break;
 }
 return {pins,visible};
}

// Storage owns the user's chosen name and coordinates. Reattach only the
// searchable fields for this opening of the map without changing save data.
export function savedShopDetails(saved:AtlasPlace[],byId:Map<string,Shop>){
 return saved.map(p=>{
  const shop=p.id&&byId.get(p.id);
  return shop?{...shop,...p}:p;
 });
}
