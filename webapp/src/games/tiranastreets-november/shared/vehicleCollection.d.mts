export type CollectionVehicle = Readonly<{
  id: string; name: string; url: string; sha256: string; bytes: number;
  length: number; width: number; height: number;
  driverSeat: readonly [number, number, number];
}>;
export const VEHICLE_COLLECTION: readonly CollectionVehicle[];
export const COLLECTION_BY_ID: ReadonlyMap<string, CollectionVehicle>;
export const COLLECTION_DRIVER_URL: string;
export const CIVILIAN_VEHICLE_MODELS: Readonly<Record<string, string>>;
export function collectionVehicleFor(car: {collectionVehicle?: string}): CollectionVehicle | undefined;
export type CareerVan = Pick<CollectionVehicle, 'id'|'name'|'length'|'width'|'height'|'driverSeat'>;
export const CAREER_VANS:ReadonlyMap<string,CareerVan>;
export type RoadVariant = 'passenger-van' | 'cargo-van' | 'city-car' | 'city-ev' | 'sedan-sports';
type RoadCar = {model?:string; roadVariant?:string; collectionVehicle?:string; forceVehicle?:string; racingAsset?:string; service?:string; bikeType?:string};
export function assignCareerRoadBody(car: RoadCar & {id:string}, seed?:number): void;
export function validRoadVariant(car:RoadCar):RoadVariant | undefined;
export function roadTemplateFor(car:RoadCar & {model:string}, models?:{has(key:string):boolean}):string;
export function roadVehicleFor(car:RoadCar): CollectionVehicle | CareerVan | undefined;
