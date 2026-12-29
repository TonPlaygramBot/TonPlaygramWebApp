# Tirana 27 · Kostoja e simulimit në Career

Bazë `fb77d4b6` në Linux, Node 24.22.3. Profilizimi i komponentit aktiv
`BlackwaterNovember` në Chromium me SwiftShader, 390 × 844, tregoi kohë
të shpenzuar te trafiku, kërkimet e objekteve, përplasjet dhe pastrimi i
memories. Gjatë profilizimit u izolua puna e CPU-së duke anashkaluar
rasterizimin e vazhdueshëm në mjetin lokal të testit. Simulimi dhe
vizatimi i versionit të lojës mbeten në ciklin e tyre normal.

## Matje të veçuara

| Puna e matur | Baza | Kandidati |
| --- | ---: | ---: |
| CPU për një rreze, mediana e pesë mesatareve | 3,547 ms | 0,294 ms |
| CPU për një hap trafiku, mediana e pesë serive pas ngrohjes | 30,555 ms | 17,799 ms |
| Vendosje dhe heqje e maskës së kamerës së parë, mediana | 100,46 ms | 48,32 ms |
| E njëjta veprimtari, p95 | 161,35 ms | 102,98 ms |
| Vargje private për gjeometrinë e maskës | 9 486 440 B | 2 619 432 B |

Matjet përdorën `process.threadCpuUsage()` për procesin e testit.
Hosti është i përbashkët dhe rezultatet luhaten. Të dhënat e këtyre
funksioneve kanë frekuenca të ndryshme dhe nuk mblidhen për të
parashikuar FPS. Mbetet të matet koha e plotë e kuadrit në pajisje.

### Riprodhimi

- Përdor `createState([{id:'local', name:'Turi'}], FREE_ROAM.id, 'solo')`.
  Ruaj të njëjtin grup me 2 449 mjete nga cars, traffic dhe units për
  secilin variant. Me `new StreetWorld([], false)` relievi mbetet aktiv
  dhe muret hiqen vetëm nga matja. Për i nga 0 në 449, përdor mjetin
  me indeks (i × 37) mod 2449. Nisu nga (x − 3, groundHeight(x,z) + 1,
  z − 1) me drejtim (cos(0.17i), 0, sin(0.17i)) dhe gjatësitë 1.1, 6.5,
  60 metra me radhë. Krahaso të gjithë objektin e rezultatit për çdo
  rreze. Përputhen 85 prekje mjeti dhe 365 kalime të lira.
  Mesataret në ms për pesë seri me rend të alternuar ishin
  [2.586, 2.021, 4.109, 4.491, 3.547] dhe [0.195, 0.218, 0.294, 0.354, 0.644].
- Krijo dy gjendje identike me `structuredClone` për trafikun. Për
  çdo variant kryej gjashtë seri me nga 60 hapa. Rrit `elapsed` me
  1/60 përpara çdo `updateTraffic(state,1/60,()=>{})`. Alterno rendin.
  Krahaso me `assert.deepStrictEqual` të gjitha objektet në `state.traffic`
  pas çdo serie. U përputhën të gjashta për 2 408 mjete me 1 791 NPC në
  gjendjen e qytetit. Seria e parë ngroh motorin. Mesataret në ms pas
  saj ishin [30.555, 53.575, 35.425, 24.469, 30.449] dhe
  [21.905, 29.442, 9.559, 16.661, 17.799].
- Ngarko GLB-në e Turit me GLTFLoader pa dekodim teksturash në Node.
  Alterno 21 herë `maskHead` dhe lirimin e saj për variant. Kontrollo
  të gjithë indekset e trupit, kokës dhe duarve. Kalimi i ngjyrës
  përdori 121 388, 0 dhe 9 138 trekëndësha. Hija përdori 122 184,
  96 102 dhe 9 138 për të dyja versionet. Matja e bajteve përjashton
  vargjet e ripërdorura dhe nuk mat memorien GPU.

### Kontrolli në pajisje

Hap `/games/tiranastreets?mode=ai&activity=street-career` në të njëjtin
telefon dhe WebView, me të njëjtin profil, mot, orë dhe kufi FPS.
Bëj tri kalime pas ngrohjes, nga 60 sekonda secili, në këmbë, në timon
dhe me ndërrim kamere. Regjistro FPS, p95 të kuadrit, kohën e kontrollit
të parë dhe thirrjet e vizatimit për çdo segment. Krahaso hijet, dendësinë,
rezolucionin dhe dritaret nga afër. Mbeten të paprovuara në telefon fizik.

## Kontrolli vizual në Career

Në rrugën `/games/tiranastreets?mode=ai&activity=street-career` u ngarkua
komponenti i lojës me një mjet lokal për matje. Për të mbajtur pozën, dritën
e mesditës dhe të gjitha objektet njësoj, simulimi u ndal për krahasimin.
Në të njëjtën skenë u zëvendësua vetëm funksioni i maskës së Turit.
Kamera ishte në (1033.319, 1.62, 916.297), në profilin Battery të pandryshuar,
me sipërfaqe të vizatuar 351 × 759.

| Maska e bazës | Maska e kandidatit |
| --- | --- |
| ![Para](tirana-career-frame-cost/lookdown-before.png) | ![Pas](tirana-career-frame-cost/lookdown-after.png) |

Të dyja pamjet PNG kanë të njëjtën SHA-256
`046f01d43398c686b81da03cb1d277a98837c4e4f2aff84d3650f9696c82b283`.
Në këtë pamje secila dha 134 thirrje vizatimi, 399 532 trekëndësha,
224 gjeometri dhe 80 tekstura të regjistruara nga Three.js. Pas tri
heqjeve dhe rivendosjeve të tjera të maskës së re, të njëjtët numërues
dhe skedarë PNG u ruajtën në çdo vizatim. Prerja e
dukshme e veshjes në kënd të thellë poshtë ekziston në të dyja pamjet.

### Dritaret e ngushta

Në 37 qeliza të hartës, 93 faqe në 86 ndërtesa kishin dritare të projektuara
nga larg që nuk merrnin të njëjtin xham dhe parvaz afër. Ndryshimi
aktivizohet vetëm për Career. Krahasimi i gjeometrisë gjeti 278 xhama të
përputhur shtesë dhe po aq parvaze. Në këto ndërtesa numri i trekëndëshave
të afërt u rrit nga 41 723 në 45 615 gjithsej. Gjeometria nga larg mbeti
4 627 trekëndësha. Nuk u shtuan tekstura. Maksimumi shtesë për një qelizë
ishte 252 trekëndësha. Ky është korrigjim i vazhdimësisë së modelit sipas
hartës ekzistuese. Pamja e fasadës fizike në vitin 2026 nuk u verifikua.

![Pamja e kandidatit në Rrugën Arben Broci, objekti 344111028](tirana-career-frame-cost/narrow-bay.png)

Harta © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
