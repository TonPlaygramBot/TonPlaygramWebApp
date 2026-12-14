# Bank branches and cash machines in Tirana

The two city atlases share **305 locations** from the [Geofabrik Albania extract](https://download.geofabrik.de/europe/albania.html), 2026-12-12 21:21:21 UTC. The SHA-256 is `93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. Locations reflect a dated map, with no guarantee that a branch is open or a machine is operating.

| Source evidence inside the playable boundary | Treatment |
| --- | --- |
| 177 bank records | 162 banking locations, 14 transfer or credit offices, and the central bank. Includes an Intesa headquarters. |
| 128 separately mapped ATMs | Individual destinations. Three lack operator names. Basement and upper-floor tags remain visible. |
| 156 records with an ATM service | The host itself is searchable as providing an ATM. No additional machine position is inferred. |
| One more building with an ATM flag | [Way 725968281](https://www.openstreetmap.org/way/725968281) contains the [OTP tenant](https://www.openstreetmap.org/node/11081913690) at the same address on Rruga Bardhyl. Only the tenant appears. |

Search accepts names, ATM, bankomat or a mapped address. Nearby offers Banks and ATMs. On-screen pins are spaced by zoom. Closely spaced services remain separate in search. The fictional career branches, actions, collision, racing routes and rewards are unchanged. A pin uses an OSM node or a closed way's mean vertex position. It can be inside a building. The map does not claim an exact public entrance.

## Street scene

The shared sign and relief registries move 114 signs closer to their point on the same building and add five more at uniquely containing footprints. The median distance from point to panel centre across those 114 drops from 5.66 m to 2.80 m. These are estimated wall mounts. The 112 small ATM plates rely on an explicit service flag. The updated Intesa placement on Rruga Ali Demi also frees the neighbouring Bio Ju bay under the regional storefront checks. Two old bank records absent from the extract no longer mount signs. The dedicated 9-Katëshi storefronts, Twin Towers panel and District 2 machine retain ownership.

A total of 157 banking sites have exterior identities. Five remain map-only because the existing city does not identify a unique supporting wall. Of the 128 individual machines, 35 receive new wall models and one retains its existing dedicated model. The other 92 remain map-only. Each new model uses a point inside or on a single footprint, within 1.2 m of the selected wall. The compiler checks nearby shops, entrances, buildings, roads and walkways. A race ribbon can hide a machine. The one shared instance batch and its 256 × 256 local texture are built on approach. No photographs, third-party art downloads, new colliders or financial interactions are added.

## Shared terminal appearance

The original wall terminal now has a shallow metal hood, a separate fascia
and dark display recess, a tray lip and a lower apron. The neutral metal
sample is outside the screen colours in the 256 px texture; previously the
casing unintentionally sampled the coloured header. The visual reference is
the exterior photo on [Tirana Bank's 2021 report, PDF page 119](https://www.tiranabank.al/media/636bd0231f656.pdf#page=119).
That dated photo supports the trim and recessed housing, not the current
condition or operator styling of any one mapped machine. No photo or logo
is copied: the common cabinet stays original and unbranded. Its 35 mounts,
.82 m footprint, approach limits, eight-instance maximum at full quality
and single draw batch are unchanged. There are no new network assets.

## Reproduction

Run from the repository root. Only the first step uses pyosmium. The compiler compares by default. Its optional `--write` regenerates the checked-in file for review.

```sh
python3 webapp/scripts/tirana/extractBankServices.py albania.osm.pbf > /tmp/services.json
node webapp/scripts/tirana/compileBankServices.mjs /tmp/services.json
node --test --test-isolation=none --test-concurrency=1 test/tiranaBankServices.test.mjs test/tiranaBusinessFrontages.test.mjs test/tiranaMappedBusinessFascia.test.mjs test/tiranaRegionalMarketFrontages.test.mjs
npm run test:navigation --prefix webapp -- BankServices.navigation --maxWorkers=1
```
