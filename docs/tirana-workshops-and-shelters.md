# Tirana 27 · shop windows and shelter clocks

## Where to look

The street models are shared between the November city and Tirana Racing. Try Rruga Luigj Gurakuqi for a bicycle window, Rruga Vaso Pasha for lighting, Rruga Pjetër Budi for laundry and Rruga e Elbasanit for paint. The trade comes from the local business record. The furnishings and signs are original art and do not certify how the named business looks today.

| Coverage | Count |
| --- | ---: |
| Unique entries across the five inventories that now qualify for a standard interior | 161 |
| Additional panes grouped by shop, after existing district-specific interiors | 158 shops |
| Named streets with any of the new workshop displays | 61 |
| Cycle, hardware, appliance and laundry displays | 22, 18, 12, 9 |
| Paint, lighting and electrical, housewares and sports displays | 7, 12, 7, 16 |
| Shelters in the shared street registry with a clock | 58 |

These are available sites before a race excludes scenery or the view budget culls distant objects. Three retail records already had west-corridor interiors. Their custom treatment takes precedence. The inventory of service-window rails grows from 1,756 to 1,914 across 321 named streets. No map coordinates, road clearance or collision geometry changed.

## How it works

* The regional and completion layers share a per-building storefront index. A matching ground-floor shop takes precedence over generic windows, pipes, porches and entrance bays on that wall. The Racing ribbon filters the index before any openings are reserved. The regression case uses the Mira frontage on Pjetër Budi and checks that every window upstairs survives.
* ShopWindowLayer prepares a third 1024 × 1024 texture on demand. Each of eight trades has a rear and front image in the same draw. The foreground stops at the fixed pane. Doors stay clear. Generic retail uses a neutral backing. Special entrances and estimated adjacent plots keep their original rules.
* The new page shares the existing asynchronous generator, fallback and last-owner release. It costs approximately 5.33 MiB with RGBA8 mipmaps after the first qualifying close view. It does not load on a street with only food or fashion. Enamel blade signs reuse the earlier draw and occupy two more rows of the shared texture.
* Stores with a supported weekly schedule roll their blind over the final simulated minute before a change, equivalent to three seconds on the moving city clock. This uses a fraction of the existing instance value and requires no dedicated timer. A fixed racing hour stays fixed. Midnight, split shifts and overnight periods use the same weekly schedule as the door plaque.
* The shelter clock receives the same simulated hour as the shops. One shared uniform changes the digits. The route atlas stays cached. The existing glass shader carries two bands of fine ceramic dots. Stop names, destination cards and route diagrams stay on their original panels. The time shows the game clock and does not predict arrivals.
* The five datasets and transit routes reuse the project's © OpenStreetMap contributors data under ODbL 1.0. No external textures or new network services are needed.

## Checks

Run the following from the repository root.

```sh
node --test --test-isolation=none test/tiranaShop*.test.mjs test/tirana*rontage*.test.mjs
npm run test:navigation --prefix webapp -- ShopClearance DoorTrim AddressPlaques HomeWindows BalconyLife NorthernTransitLayer retailClock retailStreet ShopPavingLayer ShopWindowLayer ShopLettering OutdoorCafeLayer coffeeCounters barWest retailNight --maxWorkers=1 --minWorkers=1
```

The inventory test exercises the five production model paths, including district overrides. Two older source assertions expected consecutive statements that have since gained an awning pass and the Bar West ownership guard. They now check those paths as well as the original track exclusions.
