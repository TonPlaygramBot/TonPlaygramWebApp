# Tirana 27 · Hapja e qytetit dhe kontrolli i pamjes

Baza e krahasimit është `52a2f55f`. Pamja, teksturat, distanca e detajeve dhe numri i banorëve mbeten në cilësimet ekzistuese. Ndryshimi është te përgatitja e hartës dhe kërkimi i objekteve që mund të pengojnë shikimin.

## Çfarë ndryshon gjatë lojës

- Shënjimet e mesit të rrugës vizatohen veçmas në profilet `street` dhe `fps`. Kur hapen të parat këto profile, shmanget prodhimi i 184 645 segmenteve që hiqeshin më pas. Të dhënat e plota mbeten të disponueshme për `racing` dhe mjetet e hartës. Pas një kërkese për katalogun e plotë, profilet e tjera ruajnë filtrimin e tyre. Një hartë statike ripërdor kthesat e llogaritura edhe për korsitë e biçikletave. Kur këto mungojnë, përgatitja e korsive mbetet graduale.
- Për 34 084 ndërtesat llogariten kufijtë e kontureve me një kalim. Kontrolli i pemëve dhe i korsive ripërdor indeksin e ndërtesave. Përzgjedhja e rrugës për fasadat e largëta kufizon kërkimet e radhës sipas distancës së parë dhe përmasave të ndërtesës. Kontrolli përfundimtar mbetet gjeometrik.
- Këndet e fasadave ruajnë precizionin në centimetra. Për shenjat pranë kamerës ruhen indekset në burim dhe ripërdoret memoria për distancat. Objektet në të njëjtën largësi ruajnë rendin origjinal.
- Kamera dhe personazhet përdorin listat ekzistuese të pengesave kur segmenti është brenda një qelize. Kalimet midis qelizave filtrojnë kufijtë dhe heqin dublikatat. Muret e dyqaneve indeksohen kur ndryshon lista e tyre, edhe kur dyqanet shtohen pas nisjes së skenës.

## Matje të izoluara

Node 24.22.3 në Linux. Medianat janë kohë CPU të fillit kryesor, në milisekonda. Hapësira e mbajtur në memorie matet pas pastrimit të detyruar të objekteve të papërdorura. Këto prova matin punë që pjesërisht mbivendosen. Shifrat nuk mblidhen dhe nuk përfaqësojnë kohën e një kuadri.

| Puna e matur | Prova për version | Para | Pas |
| --- | ---: | ---: | ---: |
| Përgatitja e shenjave dhe kthesave për 99 544 segmente rrugësh | 3 | 2 584,56 | 2 286,12 |
| 6 ndërtime indeksi me 204 504 kërkime ndërtesash gjithsej | 3 | 679,12 | 180,60 |
| Gjetja e anës së rrugës për 565 objekte | 3 | 604,67 | 195,73 |
| Indeksi i 218 636 këndeve të fasadave | 5 | 127,71 | 65,01 |
| 7 500 kontrolle të vijës së shikimit | 4 | 73,66 | 49,97 |
| 7 500 kontrolle të distancës së kamerës | 4 | 62,57 | 48,00 |

Prova e rrugëve ngarkoi fillimisht varësitë e hartës. Për çdo matje u hap një proces i ri. Koha ndryshoi nga 2 534 deri në 3 289 ms për bazën dhe nga 1 906 deri në 2 469 ms për degën. Kishte edhe procese të tjera në mjedisin e provës. Memoria e mbajtur nga kjo punë ra nga 120,22 në 86,50 MB (heap dhe ArrayBuffers). Indeksi i 240 581 vijave anësore ra nga 19,28 në 5,81 MB me të njëjtën metodë. Indeksi i këndeve ra nga 19,65 në 8,66 MB në heap. Këto janë matje të veçanta, pa përfshirë memorien e GPU-së.

Për katalogun e plotë prej 434 409 shenjash dhe për 249 764 shenjat e profilit të rrugës u krahasuan dy gjurmë SHA-256 të veçanta. Secila përputhet me bazën, përfshirë rendin, kryqëzimet, përparësitë dhe korsitë. Përputhje pati edhe për 500 kërkime të vijave, 3 256 pemë, 13 148 shenja biçikletash dhe 21 402 rezultate të kamerës dhe dukshmërisë. Prova me 4 261 rrjeta sintetike në konture reale ruajti 1 108 aplikime të materialit dhe të njëjtat koordinata UV.

## Career në shfletues

Prova përdori Chromium 156 me SwiftShader, ekran me prekje të emuluar, DPR 1, cilësinë Auto dhe vetëm burime lokale. Një paketë e izoluar e faqes reale `BlackwaterNovember.jsx` u hap me React Router në `/games/tiranastreets?mode=ai&activity=street-career`. Çdo nisje hapi proces të ri shfletuesi. Në mjetin e provës u fiksuan trafiku dhe atmosfera. Pamjet janë nga kanavaca WebGL e lojës dhe nuk përfshijnë HUD-in e React.

Koha në sekonda nga nisja e faqes deri te rifillimi i simulimit me hyrjen aktive matet përpara vizatimit të parë. Në provat me pamje raportohet veçmas çasti kur renderuesi ktheu kuadrin e parë të lojës, përpara kodimit të PNG-së. Ky është renderim me CPU dhe instrumentim për matjen e thirrjeve të vizatimit.

| Ekrani dhe rendi | Komandat para | Komandat pas | Kuadri para | Kuadri pas |
| --- | ---: | ---: | ---: | ---: |
| 390 × 844 A | 30,09 | 29,40 | 82,44 | 78,11 |
| 390 × 844 B | 31,17 | 31,79 | – | – |
| 390 × 844 C | 25,67 | 25,34 | – | – |
| 360 × 800 | 48,60 | 29,79 | 122,93 | 87,96 |

Mediana e tri nisjeve në 390 × 844 ishte 30,09 s në bazë dhe 29,40 s në degë. Dy nisje ishin më të shpejta dhe njëra më e ngadaltë. Diferenca midis medianave është e vogël krahasuar me luhatjet midis provave. Përpara krijimit të gjendjes së lojës, mediana ra nga 11,65 s në 9,66 s. Një pjesë e punës u shty për në ndërtimin e skenës dhe kjo kohë nuk është fitim i plotë në hapje. Secili version ngarkoi rreth 69,5 MB burime të dekoduara deri në aktivizimin e komandave në 390 × 844. Dy provat pa kuadër përfunduan sapo u aktivizuan komandat. Prova në 360 × 800 shërben për kontroll vizual.

Në të dyja përmasat, skedarët PNG të të njëjtit kuadër përputhen bajt për bajt. Pamjet në 390 × 844 kishin 766 thirrje vizatimi dhe 2 011 309 trekëndësha, ndërsa ato në 360 × 800 kishin 750 thirrje dhe 1 954 810 trekëndësha.

## Kontrollet

- Kaluan 175 teste Node në 33 skedarë dhe 70 teste Vitest në 17 skedarë. Ato përfshijnë ruajtjen e katalogut të plotë të shenjave, indeksimin e objekteve pranë kamerës, kalimet midis qelizave, oborret dhe muret e 24 dyqaneve.
- Kaloi `webapp/node_modules/.bin/tsc -p webapp/tsconfig.street-career.json --noEmit`.
- Build-i përmes API-së së Vite me `write: false` dha 339 rezultate, përfshirë 274 pjesë JavaScript. Nuk u ekzekutua skripti i plotë i paketimit npm me kopjimin e aseteve publike.

Nuk u matën FPS të qëndrueshme, p95 në lëvizje, memoria e GPU-së ose ngarkimi përmes rrjetit në telefon fizik, Telegram apo iOS. Racing u kontrollua në nivel të të dhënave dhe filtrave. Prova vizuale ishte vetëm për nisjen e Career.
