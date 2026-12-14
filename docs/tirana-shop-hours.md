# Tirana storefronts through the week

The existing shop hours registry contains 318 mapped business IDs. The street renderer reads these schedules at the nearest visible window, subject to the existing distance, layout and model limits. Unsourced shops retain their previous appearance. Only this registry's regular weekly patterns are supported. Public holidays, exceptional closures and changes since the source extract are outside the simulation.

The simulation starts on Wednesday, uses the atmosphere's displayed local time and advances the weekday at midnight. Racing keeps a fixed Wednesday at 14:00 or 21:00 according to the race lighting. This uses the game clock, never the phone clock. Schedule lookups distinguish split shifts, overnight service including Sunday to Monday, and days off. Closing is exclusive.

The existing lettering batch displays HAPUR or MBYLLUR above the weekly plate. Closed shop windows show an interior ribbed shutter, suppress illuminated displays and stop serving at their coffee counters. The nearby guest selection skips terraces known to be closed. Stools, buildings and other fixed fixtures stay in the scene. Street-level changes do not affect game saves, collision or store transactions.

A second, independent detail adds projecting enamel signs where the standard window plan has a trade pictogram and room opposite the door. It omits special fronts, existing trade signs, very shallow placements, barber poles and pharmacy crosses. Both faces use the glass artwork with correctly oriented lettering. One local texture and one instanced draw cover up to 18 emblems within 49 metres or six within 25 metres in battery mode. The renderer reuses these resources until scene teardown.

## Checks

At Bar Foster on Rruga e Durrësit, the counter and sign are active at 21:59 and the shutter is down at 22:00. At One on Rruga Myslym Shyri, Sunday opening breaks at 13:15 and resumes at 15:15. Check the opposite approach to see the other enamel face.

```sh
npm run test:navigation --prefix webapp -- retailClock retailStreet ShopLettering ShopWindowLayer ShopPavingLayer OutdoorCafeLayer coffeeCounters retailNight barWest --maxWorkers=1 --minWorkers=1
node --test --test-isolation=none test/tiranaShopPaving.test.mjs
```

Names, opening records and location data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The game uses its existing map and original decorative designs. The storefronts and paving remain approximate.
