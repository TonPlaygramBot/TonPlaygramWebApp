/** Original category palettes for source-named façades. Deliberately not copied
 * identities or promotional offers. This operates on existing placement only. */
const PALETTES={
 cafe:['#2d3d37','#f9e6c3','KAFE'],
 food:['#603628','#ffedc8','RESTORANT'],
 bar:['#303541','#f0e7d3','BAR'],
 bakery:['#e9d5b4','#53372d','FURRË BUKE'],
 pastry:['#633b51','#fff1de','PASTIÇERI'],
 market:['#215348','#fbf5da','MARKET'],
 pharmacy:['#f0f4e9','#216456','FARMACI'],
 hair:['#33383f','#f1f2ec','BERBER'],
 phone:['#344652','#f0eee6','TELEFONI'],
 hotel:['#333943','#ebd7a1','HOTEL'],
 bank:['#244056','#edf4f3','BANKË'],
 mall:['#313638','#ede9de','QENDËR TREGTARE'],
 kiosk:['#38534c','#f3eedb','KIOSKË'],
 institution:['#354652','#f0eddf','INSTITUCION'],
 post:['#524333','#f9e7c3','POSTË'],
 clinic:['#e4eae8','#29564e','KLINIKË'],
 exchange:['#2e4650','#f3e5bc','KËMBIM VALUTOR'],
 retail:['#473f3a','#f2e6ce','DYQAN'],
 services:['#384649','#f0ecdd','SHËRBIME'],
 automotive:['#3c474b','#f0e9d9','AUTO'],
 optical:['#405564','#eff2e5','OPTIKË'],
 sport:['#344a43','#f7e9cc','SPORT']
};
const CATEGORIES=new Map(Object.entries({
 cafe:'cafe',coffee:'cafe',restaurant:'food',fast_food:'food',bar:'bar',pub:'bar',
 bakery:'bakery',pastry:'pastry',confectionery:'pastry',chocolate:'pastry',
 supermarket:'market',convenience:'market',marketplace:'market',greengrocer:'market',
 pharmacy:'pharmacy',chemist:'pharmacy',hairdresser:'hair',barber:'hair',
 mobile_phone:'phone',telecommunication:'phone',
 hotel:'hotel',hostel:'hotel',guest_house:'hotel',bank:'bank',mall:'mall',kiosk:'kiosk',
 townhall:'institution',office_government:'institution',library:'institution',post_office:'post',
 clinic:'clinic',doctors:'clinic',dentist:'clinic',veterinary:'clinic',
 bureau_de_change:'exchange',office_telecommunication:'phone',
 clothes:'retail',shoes:'retail',florist:'retail',electronics:'retail',computer:'retail',jewelry:'retail',books:'retail',
 travel_agency:'services',office_travel_agent:'services',office_estate_agent:'services',office_insurance:'services',
 car_repair:'automotive',car_parts:'automotive',car_rental:'automotive',motorcycle:'automotive',motorcycle_repair:'automotive',
 laundry:'services',dry_cleaning:'services',beauty:'services',chemist:'pharmacy',optician:'optical',
 perfumery:'retail',houseware:'retail',video_games:'retail',fashion_accessories:'retail',baby_goods:'retail',
 watches:'retail',paint:'retail',photo:'retail',appliance:'retail',electrical:'retail',
 grocery:'market',dairy:'market',food_court:'food',money_transfer:'exchange',
 fitness_centre:'sport',sports_centre:'sport',sports_hall:'sport',
 craft_tailor:'services',craft_shoemaker:'services',craft_electronics_repair:'services',
 office_lawyer:'services',office_notary:'services',driving_school:'services'
}));
export function mappedBusinessFascia(site,face){
 if(site.visualStyle||site.kind==='fuel-sign'||!face.text||face.caption) return null;
 const role=CATEGORIES.get(site.shop||site.category||site.kind);
 const style=PALETTES[role];
 if(!style)return null;
 const [bg,fg,caption]=style;
 return {bg,fg,caption,frontage:true};
}
/** Keep large per-district textures inside older guaranteed-size GPUs. */
export function fasciaAtlasLayout(count){
 const columns=Math.min(16,Math.max(8,Math.ceil(count/85)));
 const rows=Math.max(1,Math.ceil(count/columns));
 if(rows>4096)throw RangeError('Tirana signage atlas exceeds the city registry budget');
 const cellHeight=Math.min(48,Math.floor(4096/rows));
 return {columns,rows,cellHeight};
}
