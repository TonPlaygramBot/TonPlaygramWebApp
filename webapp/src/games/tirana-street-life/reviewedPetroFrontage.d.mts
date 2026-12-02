import type {StreetLifeData} from './registry.mjs';
type Store=StreetLifeData['storefronts'][number];
export function reviewedPetroFrontage(world:{buildings:readonly unknown[];roads:readonly unknown[]},stores:readonly Store[]):(Store & {visualStyle:'petro-one-reviewed'})[];
