import type { MallGame } from '../../../tirana-mall/mallCatalog.mjs';

export type CityVenue = Readonly<{
  id: string;
  home?: string;
  name: string;
  x: number;
  z: number;
  radius: number;
  outdoor: boolean;
  games: readonly MallGame[];
}>;
export const CITY_VENUES: readonly CityVenue[];
export function nearbyVenue(player: {
  x: number;
  z: number;
  carId?: string | null;
  aircraftId?: string | null;
} | null | undefined): CityVenue | null;
export function careerLaunchRoute(game: MallGame): string;
export function careerReturnRoute(venueId: string, slug?: string): string;
export function returningTable(player: Parameters<typeof nearbyVenue>[0], params: URLSearchParams): {
  place: CityVenue;
  index: number;
} | null;
export function entranceStation(place: CityVenue, player: {x:number; z:number}): number;
