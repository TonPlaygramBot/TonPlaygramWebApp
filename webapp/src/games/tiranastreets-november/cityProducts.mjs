import { ECONOMY_PROPERTIES } from './street-career/cityEconomyDefinitions.mjs';

// Each price is the cost of that single upgrade. Homes have one unlock.
const districts = ['blloku', 'pazari', 'liqeni', 'piramida', 'lounge', 'racing'];
const prices = [240, 420, 750];
const offers = [
  ...districts.flatMap(district =>
    prices.map((priceTPG, index) => ({district, level: index + 1, priceTPG}))
  ),
  ...ECONOMY_PROPERTIES.map(place => ({district: place.id, level: 1, priceTPG: place.price}))
];
export const CITY_PRODUCTS = new Map(offers.map(offer => {
  const id = `city-${offer.district}-${offer.level}`;
  return [id, Object.freeze({id, ...offer})];
}));
