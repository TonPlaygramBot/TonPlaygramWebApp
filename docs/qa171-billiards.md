# Pool dhe Snooker · QA 171

## Coha dhe burimet

U kontrollua [CLI i Material Maker 1.8](https://github.com/RodZill4/material-maker/blob/7d6daae3c74c09720afe4138ce09699ab3591ce1/parse_args.gd#L64-L166), profili [GLTF/Plane](https://github.com/RodZill4/material-maker/blob/7d6daae3c74c09720afe4138ce09699ab3591ce1/addons/material_maker/nodes/material.mmg#L86-L115) dhe [licenca MIT](https://github.com/RodZill4/material-maker/blob/7d6daae3c74c09720afe4138ce09699ab3591ce1/LICENSE.md). Arkivi Linux 1.8 u verifikua me SHA-256 `8e8eb7050e75086cfafeb4ddc0b09c4fe117f529693e611d6fccca1651e913b3`.

**Të dyja cohat mbeten pa eksport nga Material Maker.** X11 dhe Wayland nuk u hapën. Procesi me `--headless` u ndërpre me SIGSEGV pa krijuar skedarë. Grafet origjinale [Pool](qa171-billiards/pool.ptex) dhe [Snooker](qa171-billiards/snooker.ptex) mbeten për verifikim në një makinë me ekran. Për profilin GLTF/Plane grafet kompensojnë kthimin e R dhe B nga nyja Material. Nëse përdoret eksporti i tij, ashpërsia lexohet nga G e hartës ORM.

```sh
material_maker.x86_64 --export-material --target 'GLTF/Plane' --size 128 \
  --output-dir "$TMPDIR/baize" docs/qa171-billiards/pool.ptex docs/qa171-billiards/snooker.ptex
node docs/qa171-billiards/export.mjs
```

Komanda e dytë riprodhon [gjashtë mostrat PNG](qa171-billiards/samples) nga varianti procedural i `poolRoyaleWeave.js`. Secila është 128 × 128. Ngjyra bazë është maskë neutrale me profil sRGB. Normalet RGB dhe ashpërsia gri janë të dhëna lineare. Loja mban ngjyrën e zgjedhur dhe ngarkon normalet e ashpërsinë si `NoColorSpace`, pa kërkesa rrjeti. Teksturat e vogla ndajnë burimet midis cohës dhe anëve. Për një ngjyrë në 2048², harta e vjetër RGBA e relievit kërkonte 16 MiB pa mipmap. Normalet RGBA8 dhe ashpërsia RG8 tani kërkojnë së bashku 96 KiB pa mipmap.

| Matja | Pool | Snooker |
|---|---:|---:|
| Gjatësia e përsëritjes në tavolinë | 20,68 mm | 20,68 mm |
| Modeli i fijeve | 8 cikle diagonale, 3 nënfije | 7 cikle, push gjatësor me 28 vija |
| Ashpërsia minimale–maksimale | 0,867–0,973 | 0,875–0,961 |
| RMS e normales X dhe Y | 0,195 dhe 0,198 | 0,250 dhe 0,088 |
| Devijimi standard i N·L në dritë anësore | 0,169 | 0,217 |

Vlerat janë llogaritur mbi të gjitha pikselat e normales para shkallëzimit në material, me L = (0,866, 0, 0,5). Testi krahason pjerrësitë X dhe Y me gradientin e ashpërsisë edhe në skaje. Shkalla vjen nga 8,11358 njësi UV në 2,03993 m, me përsëritje 1,52 × 8. Snooker përdor UV1 dhe kompenson shkallën e teksturës celulare. Shenjat dhe hijet e anëve ruajnë koordinatat e veta. Këto janë matje numerike të hartave. Lexueshmëria gjatë rrotullimit kërkon kontroll pamor në pajisje.

## Kontakti dhe kostoja

Për numrat e Pool, shkëlqimi i shtresës së sipërme ulet vetëm brenda dy disqeve të shtypura. Në Tiranë, `gameFloor.ts` vendos 16 ose 22 topat sipas sipërfaqes së matur dhe vizaton hijet e kontaktit në një grup instancash. Te Pool hiqet boshllëku i mëparshëm prej 0,78 mm. Snooker përdor të njëjtën lidhje të cohës në `clubSnooker.ts`. `clubTables.ts` mbulon lojërat e tjera të klubit.

Për jetëgjatësinë u konsultua [Effekseer.Instance.cpp](https://github.com/effekseer/Effekseer/blob/b5700082b49bc5f919610880dafddc90211a9a4e/Dev/Cpp/Effekseer/Effekseer/Effekseer.Instance.cpp#L486-L550), [MIT](https://github.com/effekseer/Effekseer/blob/b5700082b49bc5f919610880dafddc90211a9a4e/LICENSE). Zbatimi ynë përdor kohën nga kontakti i majës, shuan grimcat brenda 330 ms dhe i fsheh në rishfaqje ose me lëvizje të reduktuar. Asnjë nga dy motorët nuk përfshihet në lojë.

Në fuqi 1, Pool krijonte 26 sprite dhe 26 materiale për goditje. Tani të dyja lojërat ripërdorin një grup me deri në 26 instanca, një material dhe një atlas 64² R8 prej 4 KiB me katër forma. Në 100 përsëritje u verifikuan identiteti i objekteve dhe lirimi i njëhershëm. Secila thirrje e dyfishtë e kontaktit dha një impuls me po atë shpejtësi e spin. Fuqia 0,71 nuk krijoi re, kurse 0,72 krijoi një.

Në Node 24.22.3, `process.threadCpuUsage` për një goditje të plotë dhe 21 hapa nga 16 ms dha mesatarisht 4,906 ms para dhe 0,009 ms pas. U përdorën pesë goditje për ngrohje, pastaj 40 matje me funksionet e `d97f42b5` dhe 4096 me grupin e ri. Kjo provë e izoluar përfshin vetëm kodin e pluhurit në CPU. Ngarkesa e hostit ishte e lartë dhe llogaritjet e lëvizjes në GPU mbeten jashtë matjes.

## Kontrolli i përsëritshëm

Kaluan 32 raste Node dhe 10 raste Vitest. Dy verifikimet e skedarit origjinal të Pool u përsëritën me [modelin Showood të fiksuar](https://github.com/ekiefl/pooltool/blob/bce1788cddb7650e3e324439d4fe670723e69332/pooltool/models/table/seven_foot_showood/seven_foot_showood.glb) dhe SHA-256 të profilit të projektit. Variabli `SHOWOOD_GLB_PATH` duhet të tregojë këtë kopje lokale për t'i përfshirë ato.

```sh
node --test --test-concurrency=1 test/billiardMaterials.node.mjs test/billiardBallVisuals.node.mjs \
  test/poolRoyaleProcedural.node.mjs test/poolRoyaleShowoodGeometry.node.mjs test/snookerUploadedTable.node.mjs
cd webapp
node node_modules/vitest/vitest.mjs run --config vitest.navigation.config.mjs --maxWorkers=1 --minWorkers=1 \
  --testTimeout=60000 src/games/tiranastreets-november/street-career/city/club{Snooker,Tables}.navigation.test.ts
```
