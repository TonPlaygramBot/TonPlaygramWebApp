# 07 dhe 08 · Kalimi i këmbësorëve dhe mbështetja e këmbës

## 07 · Bulevardi Zhan d’Ark

Prova lidh [hyrjen e urës për këmbësorë](https://www.openstreetmap.org/node/11565729991) me trotuarin përballë, përmes [vijave të bardha](https://www.openstreetmap.org/way/1256318429) pranë [semaforit 6300933257](https://www.openstreetmap.org/node/6300933257), versioni 7. Të dhënat janë nga harta e lojës, © [kontribuuesit e OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL 1.0. Gjerësia e modeluar e shtegut është 2,4 m. Faza e gjelbër ndjek orën e lojës.

- `webapp/scripts/tirana/bakePedestrianCrossing.mjs` lexon nga `WORLD` vetëm trotuaret `1244237896:0` dhe `1225090165:9` dhe dy pjesët e kalimit. Ura në nivelin e sipërm, lumi dhe pjesa tjetër e rrugës mbeten jashtë rrjetit. Qeliza është 5 cm, sektori 4,8 m dhe rrezja e këmbësorit 45 cm.
- `pedestrianCrossing.tiles.json` ruan dy rrjete me nga 10 sektorë, origjinën lokale, parametrat dhe versionin e hartës. SHA-256 i semaforit dhe katër segmenteve është `3ebffed14be5921ef00ee3ea19536dc38efe20ef0e5499be68e3e155cd822a00`. Pengesa e provës zë 1 m përgjatë shtegut dhe 1,12 m nga njëra anë. Nuk shtohet objekt në qytet.
- Detour rilexon rrjetet dhe gjen rrugët për të dy drejtimet para publikimit. Loja përdor vetëm `pedestrianCrossingData.mjs` prej 559 bajtësh. Në telefon nuk ka ndërtim rrjeti, kërkim të ri në WASM apo ngarkim të skedarit me sektorët.
- Në lojën solo, `pedestrianIntent` zgjedh destinacionin. Ndihma aktivizohet vetëm për një civil në këmbë në segmentin përkatës. Në hyrje kontrollohet edhe ora ekzistuese `pedestrianGreen`. Pas hyrjes, këmbësori mund ta përfundojë kalimin. Kontrolli i mjeteve në lëvizje dhe intervali i pritjes vazhdojnë edhe kur drita është e gjelbër. `steerNPC` ruan shmangien lokale dhe shërben si rezervë. Popullsia dhe rrugët e automjeteve nuk ndryshojnë.

Në provën e parë me pengesë, ndërrimi i drejtimit deri në 55 cm para nyjës nxori një këmbësor nga trotuari. Tani ai përfundon segmentin e hyrjes kur kthesa e hershme i pret rrugën te pengesa.

| Prova | Mbërritje | Ngecje | Hyrje me të kuqe | Kërkimi Detour p50 | p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Pa pengesë | 20/20 | 0 | 0 | 0,496 ms | 15,196 ms |
| Me pengesë | 20/20 | 0 | 0 | 0,075 ms | 5,980 ms |

Për secilin variant u provuan 10 pozicione nisjeje në secilin drejtim. Ora fillon me hapa 1,6 s dhe simulimi ecën me hapa 50 ose 400 ms. Itinerari quhet i përfunduar brenda 55 cm nga fundi dhe i ngecur nëse tejkalon 80 s. Shkelja numërohet kur këmbësori hyn në karrexhatë me të kuqe. Prova izolon katër segmentet që këmbësori të mos zgjedhë një dalje jashtë zonës. Testi kontrollon edhe kufirin e trotuarit, pengesën dhe pritjen për një mjet të ndalur.

Kohët matin vetëm `computePath` për itinerarin e plotë në Node 24.22.3, në një makinë të ngarkuar. Ka vetëm 20 matje për variant. Radha e provave dhe ngarkesa e makinës ndikojnë në rezultat. Nuk u matën kuadro në telefon.

**Burime të lexuara përpara ndryshimit.** [Recast v1.6.0, Sample_TileMesh.cpp](https://github.com/recastnavigation/recastnavigation/blob/v1.6.0/RecastDemo/Source/Sample_TileMesh.cpp#L794-L859) për kufijtë dhe hapësirën mbrojtëse të sektorëve, [erozioni sipas rrezes](https://github.com/recastnavigation/recastnavigation/blob/v1.6.0/RecastDemo/Source/Sample_TileMesh.cpp#L959) dhe [licenca zlib](https://github.com/recastnavigation/recastnavigation/blob/v1.6.0/License.txt). Lidhja WebAssembly [recast-navigation 0.44.0](https://www.npmjs.com/package/recast-navigation/v/0.44.0) ka licencë MIT dhe përdoret vetëm në gjenerues.

## 08 · Lëvizja dhe kontakti

`SharedHumans.ts` jep distancën e shfaqur. Për ecjen procedurale të një civili, `humanoidAnimation.mjs` përdor peshën ekzistuese të ecjes sipas shpejtësisë për të kufizuar korrigjimin nga 5,5 në 12 cm sipas shkallës së trupit. Pas përzierjes së pozës, kyçi mbetet pranë pikës së mbështetjes në planin XZ. Korrigjimi zbehet nga faza 0,5 në 0,7 gjatë ngritjes së këmbës. Zgjidhja IK e gjurit dhe orientimi i shputës bëhen në fund. Zhvendosja e menjëhershme, ndryshimi i pozës ose intervalet mbi 120 ms pastrojnë mbështetjen e vjetër. Skeleti, klipet GLB dhe `AnimationMixer` ruhen.

| Hz | Nisja, mm para → pas | Kthesa, mm para → pas | Ndalimi, mm para → pas |
| ---: | ---: | ---: | ---: |
| 30 | 139,5 → 26,7 | 277,4 → 8,1 | 59,9 → 3,8 |
| 60 | 140,1 → 29,1 | 299,3 → 7,4 | 60,3 → 3,8 |
| 120 | 140,3 → 30,3 | 312,7 → 11,2 | 60,4 → 3,8 |

Matja përdor skeletin e `citizen-2.glb`, lartësi 1,76 m dhe farë 127. Çdo kolonë mbulon një sekondë. Shpejtësia arrin 1,4 m/s për 0,45 s, kthesa është 90° dhe frenimi zgjat 0,45 s. Mblidhet zhvendosja horizontale e kyçit në kuadrot radhazi me të njëjtën këmbë mbështetëse. Kjo matje nuk përfshin lëvizjen e majës së këpucës nga rrotullimi i saj.

Në tenis, `poseAthlete` ruan pozicionin e goditjes, përdor dorën ndihmëse gjatë përgatitjes dhe e liron gjatë rikthimit. Në pingpong, `applyHumanPose` përpunon trungun dhe mbështetjen para korrigjimit të kyçit dhe vendosjes së raketës. Kaluan 10 kontrollet ekzistuese për Turi, kapjen, shërbimin, goditjen dhe rikthimin, përfshirë kontaktin e raketës me topin në të dy anët. Këto dy sisteme dhe kuadri i kontaktit mbetën të pandryshuar. Kaluan edhe 8 kontrollet e qytetarit.

**Burime të lexuara përpara ndryshimit.** ozz-animation 0.16.0 me [licencë MIT](https://github.com/guillaumeblanc/ozz-animation/blob/0.16.0/LICENSE.md), [BlendingJob](https://github.com/guillaumeblanc/ozz-animation/blob/0.16.0/src/animation/runtime/blending_job.cc), [peshat dhe sinkronizimi i cikleve](https://github.com/guillaumeblanc/ozz-animation/blob/0.16.0/samples/blend/sample_blend.cc#L139-L170) dhe [renditja e korrigjimeve të këmbës](https://github.com/guillaumeblanc/ozz-animation/blob/0.16.0/samples/foot_ik/sample_foot_ik.cc#L101-L138). U përdorën parimet e sinkronizimit dhe renditjes së pozës. Asnjë skedar `.ozz` nuk i kalon ngarkuesit glTF.

## Riprodhimi nga rrënja e projektit

```sh
export RECAST_PREFIX="$(mktemp -d)"
npm install --prefix "$RECAST_PREFIX" --ignore-scripts --no-audit --no-fund recast-navigation@0.44.0
node webapp/scripts/tirana/bakePedestrianCrossing.mjs --check
node --test --test-isolation=none \
  webapp/src/games/tiranastreets-november/shared/pedestrianCrossing.test.mjs \
  webapp/src/games/tiranastreets-november/street-career/pedestrianMotion.test.mjs \
  test/tiranaStreetGreeting.test.mjs test/tennisRacketPose.test.mjs
```

Për rigjenerim pas ndryshimit të hartës, ekzekuto gjeneruesin pa `--check`.
