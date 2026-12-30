/** Original Blender collection. Metres, native +X nose; no mesh/material reduction. */
export const VEHICLE_COLLECTION = Object.freeze([
  {
    "id": "benz",
    "name": "Mercedes-Benz S 65 AMG W221",
    "url": "/assets/tirana-streets/vehicle-collection/benz.glb",
    "sha256": "e648902e335047042efad448ea7fd1c658dfd4dc2d2ae58b076e2294aec9ad80",
    "bytes": 5001948,
    "length": 5.220000267028809,
    "width": 2.113741159439087,
    "height": 1.5063360929489136,
    "driverSeat": [
      -0.12,
      0.57,
      -0.43
    ]
  },
  {
    "id": "bmw",
    "name": "BMW M3 GT3",
    "url": "/assets/tirana-streets/vehicle-collection/bmw.glb",
    "sha256": "4d73b3d7896e48933c4647946704ec7fc9d83d3c6b7dc8b923ef9d5f9ae25bd5",
    "bytes": 3610124,
    "length": 4.75,
    "width": 1.9765241146087646,
    "height": 1.3826935291290283,
    "driverSeat": [
      -0.24,
      0.47,
      -0.42
    ]
  },
  {
    "id": "range",
    "name": "Range Rover Sport 2018",
    "url": "/assets/tirana-streets/vehicle-collection/range.glb",
    "sha256": "25dbd07c141712c57bd011aebe51702b32246cc83c6783ec11c52b24e74edd45",
    "bytes": 7551144,
    "length": 4.869999885559082,
    "width": 2.172074794769287,
    "height": 1.8073318004608154,
    "driverSeat": [
      -0.12,
      0.85,
      -0.43
    ]
  },
  {
    "id": "audi",
    "name": "Audi A8 Custom 2018",
    "url": "/assets/tirana-streets/vehicle-collection/audi.glb",
    "sha256": "fdb03e19a9a3598b06dcffc6a2ac894766b9c765f435efb08f50a1389f56cb96",
    "bytes": 6959904,
    "length": 5.170000076293945,
    "width": 2.1459572315216064,
    "height": 1.487999439239502,
    "driverSeat": [
      -0.08,
      0.55,
      -0.43
    ]
  },
  {
    "id": "ford",
    "name": "Ford Focus",
    "url": "/assets/tirana-streets/vehicle-collection/ford.glb",
    "sha256": "e48610296f748220ff77ef254934734b07a77e1db12f1ee03c87070aecb4cdcb",
    "bytes": 3476592,
    "length": 4.059999942779541,
    "width": 1.826794981956482,
    "height": 1.5723010301589966,
    "driverSeat": [
      -0.2,
      0.61,
      -0.39
    ]
  },
  {
    "id": "fiat",
    "name": "Fiat Punto GT 1995",
    "url": "/assets/tirana-streets/vehicle-collection/fiat.glb",
    "sha256": "1e831d44bc6b3ff253d5e8496a226d2e422068efb9d45022e3f155ddac5c9bcb",
    "bytes": 16341268,
    "length": 3.759999990463257,
    "width": 1.9221205711364746,
    "height": 1.7362756729125977,
    "driverSeat": [
      -0.1,
      0.51,
      -0.37
    ]
  },
  {
    "id": "jaguar",
    "name": "Jaguar I-Pace",
    "url": "/assets/tirana-streets/vehicle-collection/jaguar.glb",
    "sha256": "332470befbafc6e443905fb713e50ab9304d25a67e1a2f5c8d259c871b10b5a0",
    "bytes": 3621176,
    "length": 4.680000305175781,
    "width": 2.0794687271118164,
    "height": 1.603254795074463,
    "driverSeat": [
      -0.1,
      0.68,
      -0.42
    ]
  },
  {
    "id": "ferrari",
    "name": "Ferrari 458 Spider",
    "url": "/assets/tirana-streets/vehicle-collection/ferrari.glb",
    "sha256": "f61dd84634a03205ba59cc839006489757f3579f26dfda1c76fb55492036c5ac",
    "bytes": 3967680,
    "length": 4.529999732971191,
    "width": 2.2553367614746094,
    "height": 1.2349133491516113,
    "driverSeat": [
      -0.32,
      0.38,
      -0.38
    ]
  },
  {
    "id": "bugatti",
    "name": "Bugatti La Voiture Noire 2019",
    "url": "/assets/tirana-streets/vehicle-collection/bugatti.glb",
    "sha256": "03adf35a5462c92d3dbecbd7cc433a5983751c7d924966f3bba996c50ce84e99",
    "bytes": 4784968,
    "length": 4.539999961853027,
    "width": 2.016184091567993,
    "height": 1.1363942623138428,
    "driverSeat": [
      -0.12,
      0.23,
      -0.38
    ]
  },
  {
    "id": "landrover",
    "name": "Land Rover Defender Grasmere",
    "url": "/assets/tirana-streets/vehicle-collection/landrover.glb",
    "sha256": "90753148ceedd1087ed6a388def51b1809d0b00623589860e29c6f49bc73b2e2",
    "bytes": 5733524,
    "length": 5.0199995040893555,
    "width": 2.1208837032318115,
    "height": 2.036067485809326,
    "driverSeat": [
      0.06,
      1.02,
      -0.43
    ]
  }
,
  {"id":"golf-gti","name":"Volkswagen Golf GTI 2025","url":"/assets/tirana-streets/city-mobility/golf-gti.glb","sha256":"a7c8b73910b22fbfa7abbe03d362db4b4565da1986f473383f719bbea6ac62b1","bytes":7045908,"length":4.29,"width":2.103,"height":1.488,"driverSeat":[0.28,0.52,-0.39]}
].map(c=>Object.freeze({...c,driverSeat:Object.freeze(c.driverSeat)})));
export const COLLECTION_BY_ID = new Map(VEHICLE_COLLECTION.map(c=>[c.id,c]));
// Local civilian vans use the original street coachwork. Keep these out of
// the downloadable GLB collection and its limited driver slots.
const van = (id,name,height) => Object.freeze({id,name,length:5.01,width:1.96,height,
  driverSeat:Object.freeze([.469,.72,-.448])});
export const CAREER_VANS = new Map([
  ['passenger-van',van('passenger-van','Passenger van',1.93)],
  ['cargo-van',van('cargo-van','High-roof panel van',2.28)]
]);
// Keep simulation roles (taxi, race rival) independent from visual assets.
export const CIVILIAN_VEHICLE_MODELS = Object.freeze({
  sedan: 'benz', 'sedan-sports': 'audi', taxi: 'benz',
  'city-car': 'ford', sport: 'audi', 'city-ev': 'jaguar',
  'passenger-van':'passenger-van', 'cargo-van':'cargo-van'
});
// Keep the job (e.g. taxi) separate from the body, including when the car
// changes hands. The same seed and traffic ID always yield the same model.
// These are gameplay weights, not registration statistics. Limit expensive
// Audi meshes and leave the reserved collection and service slots alone.
const curbBodies = ['city-car', 'city-ev', 'sedan-sports', undefined];
export function assignCareerRoadBody(car, seed) {
  if (!Number.isInteger(seed) || (car.model !== 'sedan' && car.model !== 'taxi') ||
      car.forceVehicle || car.collectionVehicle || car.racingAsset || car.service || car.bikeType) return;
  let body;
  if (/^parked-[0-3]$/.test(car.id)) {
    const slot = Number(car.id.at(-1));
    body = curbBodies[((seed & 3) + slot * ((seed & 4) ? 3 : 1)) % 4];
  } else if (/^traffic-\d+$/.test(car.id)) {
    // Mix the sequential ID with the session seed once, never per frame.
    let n = (Number(car.id.slice(8)) ^ seed) >>> 0;
    n = Math.imul(n ^ (n >>> 16), 0x21f0aaad);
    n = Math.imul(n ^ (n >>> 15), 0x735a2d97);
    const draw = (n ^ (n >>> 15)) & 31;
    // Vans replace a small slice of the compact-car draw, never taxis.
    body = car.model==='sedan' && draw<4 ? (draw<2?'passenger-van':'cargo-van') :
      draw < 14 ? 'city-car' : draw < 24 ? 'city-ev' : draw < 26 ? 'sedan-sports' : undefined;
  } else return;
  if (body) car.roadVariant = body;
  else delete car.roadVariant;
}

export function validRoadVariant(car) {
  if ((car.model !== 'sedan' && car.model !== 'taxi') || car.collectionVehicle ||
      car.racingAsset || car.forceVehicle || car.service || car.bikeType) return undefined;
  const key = car.roadVariant;
  if(car.model==='sedan' && CAREER_VANS.has(key))return key;
  return key === 'city-car' || key === 'city-ev' || key === 'sedan-sports' ? key : undefined;
}

export function roadTemplateFor(car, models) {
  const key = validRoadVariant(car);
  if (!key) return car.model;
  if (!models || models.has(key)) return key;
  // An optional model can finish late or fail. Keep a detailed car visible
  // from the same pool until its own source is ready.
  if (models.has('city-car')) return 'city-car';
  if (models.has('sedan')) return 'sedan';
  if (models.has('sedan-sports')) return 'sedan-sports';
  return key;
}

export function collectionVehicleFor(car) { return COLLECTION_BY_ID.get(car.collectionVehicle); }
export function roadVehicleFor(car) {
  const original=collectionVehicleFor(car);
  if(original || car.forceVehicle)return original;
  const id=CIVILIAN_VEHICLE_MODELS[roadTemplateFor(car)];
  return COLLECTION_BY_ID.get(id) || CAREER_VANS.get(id);
}
export const COLLECTION_DRIVER_URL = '/assets/table-tennis/chess-human.glb';
