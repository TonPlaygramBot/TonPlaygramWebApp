# Tirana 27 · Dyqanet dhe koha e renderimit në Career

Baza `95df650c`, dega `codex/tirana-visibility-and-local-shops-185`. Në `/games/tiranastreets?mode=ai&activity=street-career` afrohu në këmbë nga trotuari te një dyqan i hapur. Zgjidh **Hyr**, ec drejt banakut, përshëndet punonjësin dhe provo **Dil**. Dhoma përdor renderuesin e klubit. Personazhi kthehet në qytet. Ka ende hyrje të pakonfirmuara dhe fasada pa vizitë.

## Ambientet

| Mon Chéri · më parë | Mon Chéri · tani |
| --- | --- |
| ![Pamja e hyrjes para ndryshimit](mon-para.png) | ![Menu, pako kafeje dhe ndriçim mbi banak](mon-pas.png) |

| Harli · Barrikadat | Choose Balkans · te banaku | One · Bajram Curri |
| --- | --- | --- |
| ![Harqet dhe tavani](harli.png) | ![Tabela e udhëtimeve](choose-balkans.png) | ![Stenda SIM](one.png) |

Pamje WebGL të komponentit të lojës `BusinessVisit` në Chromium me SwiftShader, në 390 × 844 dhe 360 × 800. Testi i izoluar përdori dy GLB-të e qytetarëve dhe një pritës lokal në vend të simulimit të rrugës. Pamjet e Mon Chéri janë në momentin e hyrjes me të njëjtin rezolucion dhe dritë. Pozicioni fillestar ndryshoi që banaku dhe punonjësi të duken në qendër. U kontrolluan 12 vizita, afrimi dhe dalja, përfshirë zgjedhjen e itinerarit te Pastiçeri Reka. Pas mbylljes së secilës dhomë, numrat e gjeometrive dhe teksturave u kthyen në bazën e përbashkët të asaj seance.

[Burimet dhe kufijtë për secilin biznes](referenca.md) · [Inventari i hartës](../tirana-business-184/README.md) · © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

- Nga 3 137 hyrje kandidate, 1 927 kanë stenda, pajisje ose mobilie të përshtatura për 76 etiketa aktivitetesh. Shembuj janë karrigia dentare, rafti i veglave, makina qepëse dhe banaku i peshkut. Veprimet dhe tekstet e punonjësit janë pjesë e simulimit.
- 100 përputhje me bizneset e hulumtuara përfshijnë 59 stenda SIM, 6 ekspozime të Neptun, 16 Mon Chéri, 10 Sophie, 2 Harli dhe 7 pika të tjera. Gjashtë prej tyre marrin njëkohësisht edhe mobilimin e ri sipas aktivitetit. Kjo jep 2 021 hyrje të dallueshme me detaje shtesë. Për 1 116 të tjerat mbetet modeli i kategorisë, me të njëjtin përmirësim të dyshemesë, hijeve dhe kuadrimit.
- Auditimi gjeneroi çdo dhomë veçmas. Të 188 220 mostrat në korridoret qendrore ishin të kalueshme. Kontrolli i rrugës deri te secila hyrje dhe verifikimi i secilit ambient real mbeten të hapura.
- Mobilimi me instanca ra mesatarisht nga 12 403 në 10 936 trekëndësha për dhomë. Maksimumi ra nga 25 920 në 20 866. Kufiri i matur mbeti 10 grupe. Këto shifra përjashtojnë personazhin dhe panelet. Me ta, 12 mostrat WebGL dhanë 18–21 thirrje vizatimi dhe 19 225–29 963 trekëndësha. Ka ambiente më të detajuara ku kostoja u rrit. Për shembull, Mon Chéri kaloi nga 26 677 në 27 895 trekëndësha me 19 thirrje.
- Krahasuar me build-in e mëparshëm të së njëjtës hyrje, skedari i ngarkuar sipas kërkesës `BusinessVisit` kaloi nga 24 347 në 49 729 bajte, ose nga 10 744 në 20 630 bajte me gzip. Nuk u shtuan shkarkime fotografish, API të jashtme ose varësi të reja.

## Kamera dhe CPU

Për të provuar cilësimet përdor **Settings → Graphics & performance**, me **Auto**, objektivin 60 dhe **Show performance**. Zgjedhjet ekzistuese të lojtarit ruhen. Në Career tolerohen vulat kohore të rrumbullakosura të shfletuesit deri në 2 ms. Në 10 sekonda sintetike me orë 1 ms dhe 60 rifreskime për sekondë, planifikuesi pranoi 600 nga 600 thirrje kundrejt 400 më parë. Kur pajisja furnizoi vetëm 30 thirrje në sekondë me objektiv 60, të dy versionet pranuan 300. Kjo provon ritmin e planifikuesit. Nuk mat FPS në telefon.

Në Career, vijat e rrugës, xhamat dhe grupet e mureve ndahen në intervale më të vogla për provën e fushëpamjes. Kalimi në profil me hije reale rikthen indeksin e plotë të objekteve që hedhin hije. Matricat e grupeve të fshehura të protestës përditësohen kur grupi rishfaqet. Skeletet aktive vazhdojnë të përditësohen të plota. Kufijtë janë konservativë. Mund të mbeten objekte pas mureve ose trekëndësha jashtë ekranit brenda një grupi që prek kuadrin.

### Matja e jashtme

Në Chromium me SwiftShader u hap hyrja e lojës përmes `BlackwaterNovember.jsx`, me profil ekonomik, orë të fiksuar, 360 × 800 dhe buffer 324 × 720. Prova lokale vendosi kamerën te (123,669 m, 1,62 m, 160,034 m). E njëjta skenë e ngrirë, me modele të përbashkëta, përdori përzgjedhësin e bazës dhe atë të kandidatit me indekse të veçanta, përmes `CityRelief.draw`. Krahasimi përfshin edhe ndryshimin te grupi i personazheve. Regjistrimet janë nga kanavaca WebGL pa HUD.

| Këndi | Trekëndësha para → pas | Thirrje para → pas | Pamjet |
| --- | ---: | ---: | --- |
| Bar Aleanca | 734 429 → 684 798 | 382 → 382 | [Para](aleanca-para.png) · [Pas](aleanca-pas.png) |
| Kthim i kamerës me 1,30 rad | 1 344 783 → 1 296 942 | 509 → 509 | [Para](kthesa-para.png) · [Pas](kthesa-pas.png) |

Dy skedarët e secilit çift dolën identikë në bajte. Numri i thirrjeve nuk ra. Shkurtimi i listave të indekseve shmangu trekëndësha të padukshëm brenda të njëjtave thirrje. Numrat e burimeve të WebGL në këtë provë përfshijnë kopjet e të dy varianteve.

### CPU dhe cilësimet

Tre seri të alternuara përpara/pas në të njëjtën skenë pas ngarkimit. Secila përfshiu dy raunde nxehjeje dhe shtatë të matura. Tabela jep medianën e 21 mesatareve të raundeve për variant. Matja e përbashkët përfshin 36 përsëritje të `select`, `scene.updateMatrixWorld()` dhe `restore` për raund. Veçmas, 90 përsëritje të përzgjedhjes dhe rikthimit. Në kthesë u zbatua i njëjti ndryshim i kamerës `1.5 * sin(i / 12)` në radianë. Simulimi dhe GPU-ja përjashtohen nga ky test.

| Koha për thirrje në Chromium | Baza | Kandidati |
| --- | ---: | ---: |
| Matricat dhe përzgjedhja, kamera fikse | 7,55 ms | 4,98 ms |
| Matricat dhe përzgjedhja, kamera në kthim | 7,14 ms | 6,84 ms |
| Vetëm përzgjedhja në kthim | 0,87 ms | 1,40 ms |
| Përgatitja një herë e kufijve, medianë e 7 matjeve | 126,4 ms | 158,0 ms |

Ka kosto shtesë për ndarjen e gjeometrisë dhe përzgjedhjen më të hollësishme në kthesë. Kursimi kryesor vjen nga grupet e fjetura. Në një protestë ku të gjithë janë aktivë, përfitimi mund të jetë më i vogël. Një seri e mëparshme me punë të tjera aktive në host dha 9,39 → 7,98 ms pa lëvizje dhe 15,93 → 14,67 ms në kthim. Rezultatet varen nga ngarkesa e hostit. Përgatitja e kufijve nuk përfshin indeksimin ose hapjen e plotë të lojës.

Nuk u matën FPS të luajtshme, p95 i ndeshjes, koha e kontrollit të parë apo memoria fizike GPU. SwiftShader përdor CPU-në për WebGL. Mbeten prova të zgjatura në ecje, në makinë dhe në protestë në Android, Telegram, iOS dhe Galaxy S25 Ultra.

### Riprodhimi

Node 24.22.3 nga rrënja e projektit. Kaluan 79 teste Node, 63 Vitest, kontrolli TypeScript dhe auditimi i dhomave.

```bash
node --test --test-concurrency=2 test/tirana{CareerStorefrontAudit,CentralRelief,Controls,GameplayFrameStats,PausedRenderBudget,BusinessExpansion,BusinessFrontages,CityBusinessExpansion,MappedBusinessFascia,VerifiedStorefrontBoards}.test.mjs test/tirana{MobileQuality,RenderBudget,VisibilityBudget,CareerFrameBudget}.test.cjs
npm --prefix webapp run test:navigation -- StaticCityView CareerCastRoot CareerMarchView BusinessInterior BusinessVisit BusinessAttendant BusinessDoorRuntime roadDashGeometry --maxWorkers=1 --minWorkers=1 --testTimeout=120000
webapp/node_modules/.bin/tsc --noEmit -p webapp/tsconfig.street-career.json
(cd webapp && ./node_modules/.bin/vite-node scripts/tirana/auditCareerRooms.ts --rows)
```

Kaloi build-i i prodhimit Vite për hyrjen e Tirana 27 me 3 217 module. Hapësira e kufizuar në disk nuk lejoi paketimin e plotë të platformës me asetet publike. Vite paralajmëroi për pjesë të mëdha dhe importin njëkohësisht statik e dinamik të VenueFixtures. Për të përsëritur build-in e kufizuar përdor një dosje të përkohshme bosh.

```bash
cd webapp
OUT="$(mktemp -d)" node --input-type=module <<'JS'
import { build } from 'vite';
import config from './vite.config.js';
await build({
  ...config, configFile: false,
  plugins: config.plugins.filter(p => !['tonplaygram-copy-public-assets', 'tonplaygram-social-app'].includes(p.name)),
  build: {
    ...config.build, outDir: process.env.OUT,
    rollupOptions: { preserveEntrySignatures: 'strict', input: { career: 'src/pages/Games/BlackwaterNovember.jsx' } }
  }
});
JS
```
