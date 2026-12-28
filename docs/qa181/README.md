# Tirana 27 · Kostoja e hyrjeve të ndërtesave

Baza e krahasimit është `1c93013d`. Në hartën e përdorur në provë ka 34 084 objekte ndërtimi dhe 32 ndërtesa me hyrje të luajtshme. Qëllimi është që hyrjet të hapen në të njëjtat vende me më pak punë gjatë nisjes dhe gjatë kalimit në qytet.

## Përgatitja e hyrjeve

`buildingAccessSites` kërkonte për çdo anë të përshtatshme të një ndërtese nëse dera do të hapej brenda një ndërtese tjetër. Tani përdor indeksin ekzistues të sigurisë së rrugëve me qeliza 80 m dhe kufi shtesë 2 m. Indeksi ruan të gjitha qelizat që prek konturi. Për secilin kandidat lokal mbetet kontrolli i saktë me `roofClearance`, përfshirë oborret. Hartat e tjera nuk marrin kandidatë nga Tirana. Nëse dy objekte kanë të njëjtin identifikues, ruhet i pari si më parë.

| Për një përgatitje pa rezultat të ruajtur | Para | Pas |
| --- | ---: | ---: |
| Pozicione të shqyrtuara për dyert | 231 | 231 |
| Kandidatë të kontrolluar për pengesa | 7 399 478 | 1 723 |
| Hyrje të zgjedhura | 32 | 32 |

Numërimi u bë veçmas me një numërues brenda kushtit të `.some()`. Rezultatet e serializuara të të 32 ndërtesave ishin identike, përfshirë godinat, drejtimin, koordinatat, lartësitë e hyrjeve dhe konturet e brendshme.

Për matjen e kohës përdora tri çifte provash në të njëjtin proces Node, pa numërues dhe me rend të alternuar. Në çdo çift u verifikua edhe barazia e plotë me `assert.deepStrictEqual`. Çdo thirrje e parë e funksionit kishte një hartë pa hyrje të ruajtura, me listën e njëjtë të ndërtesave dhe indeksin e rrugëve të ngarkuar.

| Koha e `buildingAccessSites` në ms | Prova 1 | Prova 2 | Prova 3 | Mediana |
| --- | ---: | ---: | ---: | ---: |
| Para | 2 766,23 | 2 980,18 | 2 834,77 | 2 834,77 |
| Pas | 33,53 | 31,15 | 39,86 | 33,53 |

Për të përsëritur matjen e funksionit në secilin version përdor një objekt harte të ri në çdo provë. Të dy versionet e ngarkojnë më parë sigurinë e rrugëve. Kjo përgatit indeksin që përdor loja. Koha e importit të hartës dhe llogaritja e FPS nuk përfshihen.

```sh
cd webapp/src/games/tiranastreets-november
node --input-type=module <<'JS'
import './shared/streetSafety.mjs';
import { WORLD } from './shared/world.mjs';
import { buildingAccessSites } from './shared/buildingAccess.mjs';
for(let i=0; i<3; i++) {
  const world = { ...WORLD };
  const start = performance.now();
  const sites = buildingAccessSites(world);
  console.log(performance.now()-start, sites.length);
}
JS
```

## Rifreskimi në skenë

`BuildingAccessVisuals` kontrollon skenën kur ngarkohet një banesë dhe çdo tre sekonda për objektet e reja. Një kalim i vetëm përcjell nga prindi te fëmijët identitetin e godinës përkatëse. Kjo heq kërkimet e përsëritura nga secila rrjetë deri në rrënjën e skenës. Ndërrimi i modelit të jashtëm ruan dukshmërinë e tij fillestare. Dera e lëvizshme, mobiliet e brendshme dhe objektet pa lidhje me godinën mbeten të pavarura.

Në faqen React `BlackwaterNovember.jsx` u hap rruga lokale `/games/tiranastreets?mode=ai&activity=street-career` me esbuild, Chromium dhe SwiftShader. Prova përdori të njëjtën farë për rastësinë, dritën e ditës, profilin ekonomik dhe kamerën në këmbë në pozicionin fillestar, me shikim të fiksuar. Dritarja ishte 360 × 800 dhe sipërfaqja WebGL 324 × 720.

| Matja në kuadrin e parë | Para | Pas |
| --- | ---: | ---: |
| Mediana e kontrollit të hyrjeve, ms | 18,45 | 2,45 |
| Objekte / rrjeta | 8 654 / 6 591 | 8 654 / 6 591 |
| Thirrje vizatimi | 410 | 410 |
| Trekëndësha | 585 415 | 585 415 |
| Gjeometri / tekstura | 309 / 82 | 309 / 82 |
| Gabime WebGL | 0 | 0 |

Pas tri përsëritjeve për ngrohje, u matën 12 rifreskime radhazi në të njëjtën skenë. Në bazë u thirrën `hideReplacedShells()` dhe `bindBuildingCutouts()` bashkë. Tani thirret vetëm `bindBuildingCutouts()`. Skedari JavaScript i provës me instrumentim u rrit me 565 bajte. Nuk u shtuan asete në lojë.

| Para | Pas |
| --- | --- |
| ![Pamja fillestare në Career](para.jpg) | ![E njëjta pamje pas optimizimit](pas.jpg) |

Dy skedarët JPEG janë identikë. Kuadri tregon rrugën përpara ngarkimit të banesave të detajuara. Dyert e tyre dhe udhëtimi me makinë nuk u verifikuan vizualisht. Ngarkesa e procesorit gjatë hapjes ndryshonte midis provave. Nuk ka matje të krahasueshme për kohën e hapjes së plotë, FPS, telefon fizik ose Telegram WebView.

## Testet

Kaluan 21 teste në Node 24.22.3 dhe 4 në Vitest 3.2.4, përfshirë 6 të reja. U kontrolluan hapësira për çdo hyrje, oborri brenda një poligoni që prek disa qeliza, identifikuesit e përsëritur, ngarkimi me vonesë, modeli që mungon, ndërrimi i fasadave pranë dhe larg, materiali i derës dhe lirimi i burimeve. Dy testet për ngarkimin dhe dështimin e modelit simulojnë rezultatin e ngarkuesit të asetit.

Në testet me hartën e lojës u kontrolluan hyrjet dhe daljet e 12 holleve, ngjitja e zbritja e shkallëve të banesave në Career dhe Battle Royale, si edhe vendosja e pemëve dhe devijimet e trafikut.

```sh
node --test --test-concurrency=1 \
  test/tiranaCareerEntrances.test.mjs test/tiranaPublicFoyers.test.mjs \
  test/tirana27-career-diversions.test.mjs test/tiranaRoyaleExteriorRoofAccess.test.mjs \
  test/tiranaSoloStreetTreeInfill.test.mjs \
  webapp/src/games/tiranastreets-november/street-career/royaleRoofStairs.test.mjs
npm --prefix webapp run test:navigation -- BuildingAccessVisuals RoofStairVisuals --maxWorkers=1 --minWorkers=1
```

### Ndërtimi i rrugës së lojës

Vite 4.5.14 përpunoi 3 204 module. Prova e parë e izoluar u ndal sepse shtesa Social kërkonte edhe hyrjen e faqes së vet. Prova e dytë përfundoi duke përjashtuar në komandën e provës vetëm shtesën Social dhe kopjimin e dosjes publike. Lista e moduleve në rezultat konfirmoi përfshirjen e `buildingAccess.mjs`, `streetFootprints.mjs`, `streetSafety.mjs` dhe `BuildingAccessVisuals.ts`.

Vite paralajmëroi për importin e përzier statik dhe dinamik të `VenueFixtures.ts` dhe disa skedarë të mëdhenj. Një nga grupimet JavaScript të kësaj prove, me emrin `vehicleFire`, zinte 19,59 MB pas minifikimit. Për të përcaktuar sa prej tij shkarkohet gjatë nisjes duhet një matje e aplikacionit të plotë. Nuk u krye paketimi i plotë i aseteve për shkak të hapësirës së kufizuar në disk.

Për të riprodhuar ndërtimin e izoluar nga rrënja e projektit përdor një dosje të përkohshme.

```sh
cd webapp
OUT=$(mktemp -d) node --max-old-space-size=4380 --input-type=module <<'JS'
import { build } from 'vite';
import config from './vite.config.js';
import { resolve } from 'node:path';
const skip = ['tonplaygram-social-app', 'tonplaygram-copy-public-assets'];
await build({
  ...config, configFile: false,
  plugins: config.plugins.filter(plugin => !skip.includes(plugin.name)),
  build: {
    ...config.build, outDir: process.env.OUT,
    rollupOptions: {
      input: resolve('src/pages/Games/BlackwaterNovember.jsx'),
      preserveEntrySignatures: 'strict'
    }
  }
});
JS
```
