# Snooker Royal · Radha e AI pas skadimit të kohës gjatë vendosjes së topit të bardhë

**Vetëm draft. Jo main, jo LIVE.** Rregullimi është i kufizuar te Regular / Vs AI pa bast, pa turne, pa Career dhe pa multiplayer. Nuk ndryshon fuqinë, fizikën, rregulloren e pikëve, skeletin ose kamerën.

## Defekti i riprodhuar

Në hyrjen normale Games → Snooker Royal → Regular / Vs AI → Start, ku lojtari ka topin e bardhë në dorë, lejuam që të përfundonte koha ekzistuese prej 60 sekondash pa vendosur topin e bardhë. Opsioni Graphics → 3D players u aktivizua në të dyja provat. Aktorët u ngarkuan me dy identitete, por loja e vjetër mbajti topin fizik joaktiv dhe i hoqi të drejtën e vendosjes lojtarit të ardhshëm. Prandaj AI nuk mund të gjuante dhe sistemi i personazheve i fshihte ata gjatë mungesës së topit aktiv. Nuk ishte defekt i ngarkimit të personazhit.

Ruajmë rezultatin ekzistues të faullit dhe të drejtën e vendosjes vetëm kur topi i bardhë mbetet i pavendosur në fund të radhës. AI vazhdon të përdorë vendosjen ekzistuese dhe goditjen e zakonshme. Nëse përdoruesi e kishte konfirmuar vendosjen, sjellja mbetet si më parë. Asnjë faull fizik nuk shpiket.

## Provat e hyrjes reale lokale

Chromium SwiftShader, viewport 390 × 844, disposable account, rrjeti i jashtëm i bllokuar. Pa parametër `humans=1`, pa ndryshim të timer-it ose të radhës. Nisje të veçanta të lojës në main `839305d7` dhe kandidat.

| Gjendja | Para | Pas |
| --- | --- | --- |
| Faulli pas timer-it | 0–4; B ka radhën | 0–4; B ka radhën |
| Rregullat / HUD: topi në dorë | false / false | true / true |
| Topi fizik para vendosjes | joaktiv | joaktiv |
| Vendosja automatike e AI | nuk u krye | u krye |
| Topi fizik pas vendosjes | joaktiv | aktiv |
| Personazhi AI | dy aktorë të ngarkuar, të fshehur | duket gjatë radhës së AI |
| Goditja reale e AI | nuk nisi | nisi me mekanizmin ekzistues, power 0.58509298 |

Pamja e mëposhtme është nga kanavaca reale 3D, pas vendosjes dhe para goditjes së provuar. Në këtë ndeshje AI përdori Casual broad build; Turi ishte aktori lokal. Nuk është imazh i gjeneruar.

![Personazhi AI pas vendosjes](ai-after-placement.jpg)

Prova nuk pretendohet si ndeshje e përfunduar: u verifikua nisja e goditjes, jo rezultati i saj / kontakti me topat e tjerë. Përkrahja e plotë e modelit origjinal të tavolinës nuk u konfirmua në host-in e pjesshëm; tre kërkesa të palidhura për cover/gamepack dhanë 404. Modelet Turi dhe kundërshtari erdhën HTTP 200 dhe u ngarkuan. FPS në telefon fizik, multiplayer dhe build-i i plotë mbeten të paverifikuara.

## Testet

```
node --test test/snookerShotClockPlacement.node.mjs test/snookerOnlineBoundary.node.mjs test/snookerRefereeIntegration.node.mjs test/snookerRoyalAi.node.mjs
```

28/28 teste kaluan, pa anashkalime, pasi u rikthyen dy varësi të checkout-it të pjesshëm. Testi i ri për kohën e skaduar para vendosjes dështoi në main me `false !== true` dhe kaloi me patch. Testet për faullin normal, topin e bardhë të futur në xhep, fundin e frame-it dhe kufijtë online kaluan. Asnjë instrumentim QA nuk është në kodin e propozuar.

PR #26396 mbulon një çështje tjetër (mosnisja e timer-it para se tabela të ngarkohet); nuk është pjesë e këtij patch-i dhe nuk duhet bashkuar pa rishikim. PR #27070 për dorën/kapjen e stekës është gjithashtu i veçantë.

Mos e bashkoni/deploy derisa të kalojnë portat e publikimit (CI, build, verifikim normal i lojës dhe performanca). Rollback: revert i commit-it të këtij PR-je, pa migrim.
