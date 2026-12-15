# Tirana shopfront observations

## Scope

A follow-up to the [Nëntëkatëshet review](tirana-nine-storey-shopfronts.md).
The shared Tirana 27 and Racing renderer now uses local colours, lettering,
trim and selected cloth finishes for 138 existing bays. The game keeps the
original tenant, road, facade orientation, door, collision and opening hours.
The shopfronts and text are drawn procedurally. No photos, new image
requests, imported logos or new map points are involved.

The first 35 street-level photographs linked below are by **IrdiIs** on
[Panoramax](https://panoramax.xyz/), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/),
8 February to 25 March 2026. Google Street View required a CAPTCHA and
could not be used as evidence. The photos are visual references. We estimated
the colours and lettering, keeping mapped names where the lettering was
incomplete. The notes describe what can be seen in a frame. They do not
establish exact measurements, all neighbouring signs, or whether each shop
still trades. No exact street is assigned where the map lacks one. Four
candidates were left out because the evidence was limited to a category,
a canopy, or upper windows (Leksi, La Casa Dei Fiori, Marion and Diamond Dental).

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
ODbL 1.0. Each map link identifies the shop. The host column refers to the
building ID in the shared city. The runtime checks the site ID, host, original
name, position, facing and width before using a finish. A relocated or renamed
business falls back to the usual renderer pending review.

## Other shopping streets

Across the in-bounds arterial and district inventory, 423 named boards on
144 named streets use the physical board aspect ratio to correct stretched
type. The 633 standard frames gain small recessed edge and door details in
the existing close range batch. The other 60 have custom western trims.
The figures measure the coverage of procedural details.
The two sets of improvements overlap. Camera distance and track exclusions
still determine what is visible. No roads, pavements or parcels were moved.

## Observations

### North

Shop | Street or area | Host | Panoramax | Visible details and limits
---|---|---|---|---
[One](https://www.openstreetmap.org/node/9544032260) | Rruga e Dibrës | 675564394 | [2026-02-13](https://panoramax.xyz/#pic=f12521c8-adc1-4e7a-aa48-00298541a4c6) | White One lettering on a purple fascia above tall dark-framed glazing, adjacent to a jeweller and pharmacy. Name and right-hand side of the road agree.
[Fast Food Extra](https://www.openstreetmap.org/node/10101347126) | Dibrës / Tafaj | 660616263 | [2026-02-15](https://panoramax.xyz/#pic=5bf60b23-f69c-4164-9ab5-65e4776643ff) | Dark rectangular Fast Food Extra blade and fascia with white lettering, across the road from the pharmacy. The runtime street field is empty at the Dibrës and Tafaj junction.
[Ditë e Natë](https://www.openstreetmap.org/node/9124938830) | Dibrës / Tafaj | 795003051 | [2026-02-15](https://panoramax.xyz/#pic=5bf60b23-f69c-4164-9ab5-65e4776643ff) | Ditë e Natë has white and bright green lettering, a luminous green upper stripe and a green cross on a deep blue fascia. The runtime street field is empty at the Dibrës and Tafaj junction.
[Dragon](https://www.openstreetmap.org/node/9721661850) | Rruga Tafaj | 795003051 | [2026-02-15](https://panoramax.xyz/#pic=5bf60b23-f69c-4164-9ab5-65e4776643ff) | Dark broad fascia with light Dragon script, circular mark and warm brown brick-clad supports on the left of the glazed block.
[Barber Shop London 2](https://www.openstreetmap.org/node/6840944240) | Rruga e Dibrës | 471736071 | [2026-02-15](https://panoramax.xyz/#pic=a4604301-87e8-4bcb-ab6f-adf49e429285) | London 2 has two lines in light type on charcoal, a blue and white barber pole and tall glazing beside the jeweller.
[Kasara](https://www.openstreetmap.org/node/12998865930) | Rruga e Dibrës | 471736071 | [2026-02-15](https://panoramax.xyz/#pic=7dcea620-265e-49d2-9a79-84b0b4416346) | Gold-tone raised lettering and smaller WATCHES JEWELLERY on a grey surround beside London 2. Fascia appears to spell KASHARA. Existing map spelling retained.
[Coffee O'Clock](https://www.openstreetmap.org/way/730235307) | Rruga e Dibrës | 730235307 | [2026-02-15](https://panoramax.xyz/#pic=7dcea620-265e-49d2-9a79-84b0b4416346) | White COFFEE and CLOCK capitals with gold clock on a dark fascia at the glass corner opposite London 2.
[Coffee Spot](https://www.openstreetmap.org/node/6841226812) | Rruga Kostandin Kristoforidhi | 682795218 | [2026-02-17](https://panoramax.xyz/#pic=3e687af3-d64b-4851-aff1-f974f16ed67b) | The café left of the green pharmacy cross has a rounded burgundy canopy, pale cursive lettering and a dark frame. Partial Coffee Spot script and the mapped café align.
[Arty's Snack & Coffee](https://www.openstreetmap.org/node/6838798123) | Rruga Qemal Stafa | 682795178 | [2026-02-17](https://panoramax.xyz/#pic=313a20ef-09e9-49c4-855c-9b1d1553341d) | Dark café frontage at right with a small light script sign and burgundy awning opposite the pharmacy. Partial lettering and mapped café location align.
[Orange Farmaci](https://www.openstreetmap.org/node/6841245597) | Qemal Stafa | 682795214 | [2026-02-17](https://panoramax.xyz/#pic=0ac2c317-30f4-41cd-8b14-2c1ed03f9233) | ORANGE lettering and FARMA in orange, bright green projecting cross and a scalloped dark green awning beside Livia Hotel on Qemal Stafa. No street field in runtime.
[Conad](https://www.openstreetmap.org/node/5654314421) | Bulevardi Zogu i Parë | 405907499 | [2026-02-13](https://panoramax.xyz/#pic=1140fdb0-9aa1-4b70-83a0-26ba20fb2a5f) | Red CONAD capitals and a yellow flower emblem on a dark narrow panel over the glazed storefront set into beige cladding on Zogu i Parë.
[Forma](https://www.openstreetmap.org/node/11348907729) | Rruga Hoxha Tahsin | 1210631468 | [2026-02-18](https://panoramax.xyz/#pic=e05d0a8e-8a26-4bc3-9fe3-88b63018940c) | Light FORMA capitals above a recessed glazed entrance with a slim bronze-brown base. Only the Hoxha Tahsin face is confirmed.
[Bike Forever](https://www.openstreetmap.org/node/6841226794) | Rruga Qemal Stafa | 383062053 | [2026-02-17](https://panoramax.xyz/#pic=987a2617-8416-4c2b-9acd-99aeb49dea3f) | Green board with a white bicycle symbol, light lettering and a pale scalloped awning, farther east of the yellow bicycle board. Parking sign hides part of FOREVER. The neighboring yellow board appears to carry a different name than the map.

### East

Shop | Street or area | Host | Panoramax | Visible details and limits
---|---|---|---|---
[Farmaci Bora](https://www.openstreetmap.org/node/6808309332) | Rruga Ali Demi | 726180756 | [2026-02-18](https://panoramax.xyz/#pic=2f2dd8e9-f7c3-4adc-b256-ad398991108d) | Green raised FARMACI lettering over warm pale stone, white entrance frame and projecting green cross. The name is partly obscured by a tree.
[Pizza Romea](https://www.openstreetmap.org/node/9603523277) | — | 682723386 | [2026-02-24](https://panoramax.xyz/#pic=a58ced3c-47d6-4071-95cf-34bc1000062a) | Red outlined ROMEA lettering with pale trim on the dark glazed panel beside a photo menu. The blue FITNESS sign above is separate.
[Diambe Market](https://www.openstreetmap.org/node/6812255909) | Rruga Fatos Xhani | 1154855047 | [2026-02-18](https://panoramax.xyz/#pic=fea88a22-92f0-474c-8b84-4d7cda7beb62) | Blue DIA… lettering and thick blue border on white at the right edge of the brick row. The name is partial, adjacent to the green pharmacy cross.
[Farmaci Endni](https://www.openstreetmap.org/node/6821142105) | Rruga Fatos Xhani | 1154855047 | [2026-02-18](https://panoramax.xyz/#pic=e281a018-da34-49c9-9b57-27deaf2fc4f4) | Raised pale FARMACI letters and smaller script on a muted green-grey sign above a deep green awning, next to the produce stand.
[Ozone Electronics](https://www.openstreetmap.org/node/11612207701) | Rruga Petro Nini Luarasi | 1210708943 | [2026-03-04](https://panoramax.xyz/#pic=f81d4db5-c38a-4e3e-8792-08ff68dafce4) | Black OZONE lettering on yellow, vertical yellow return, black wrap and yellow framing on two bays. The shop to the right has a different name.
[Rossmann Lala](https://www.openstreetmap.org/node/9128749877) | Rruga Ali Demi | 1188700754 | [2026-03-21](https://panoramax.xyz/#pic=aeefd89b-d877-436c-be88-167948132114) | Red …MANN & LALA lettering, red outline framing a wide display, round projecting red badge and green lower panels.
[Big Market](https://www.openstreetmap.org/node/4894444921) | Rruga Fatos Xhani | 1176584368 | [2026-02-08](https://panoramax.xyz/#pic=f46d9dce-ad6a-4e00-a8b2-4ad4cf5896b9) | Two red BIG marks on a broad white strip above solid red lower panels. The fruit stand to the right has a separate awning.
[My Clinic](https://www.openstreetmap.org/node/12468633583) | — | 1176584366 | [2026-03-03](https://panoramax.xyz/#pic=95702af7-9e16-4af8-97b8-366d856d91a9) | Raised bright green My Cli… lettering on a charcoal frontage with a thin blue strip above the door beside white clinic lettering.
[Farmaci Livida](https://www.openstreetmap.org/node/6802868428) | Rruga Bardhyl | 725969177 | [2026-02-25](https://panoramax.xyz/#pic=69511eff-8983-4dfd-8a5a-628f0e3ea0c8) | Bright green Farmaci livida lettering above the glass on a long charcoal panel, pale border and green pharmacy cross.
[Celular.al](https://www.openstreetmap.org/node/11348907728) | Rruga Bardhyl | 1233009517 | [2026-02-15](https://panoramax.xyz/#pic=c8d7aec4-98e1-4705-8c72-776a4d86210a) | Pale Celul… lettering on charcoal, striped round monogram and repeated lettering on the projecting blade just before the junction.
[Farmacia Panacea](https://www.openstreetmap.org/way/730026850) | Rruga Hoxha Tahsin | 730026850 | [2026-02-18](https://panoramax.xyz/#pic=ce7d0372-080d-4629-ab8b-5a78b541e5c9) | Raised turquoise PANACEA letters with circular mark on a light frontage, projecting green cross, pale window panels.
[En-Bi Fashion](https://www.openstreetmap.org/node/6841544462) | Rruga Hoxha Tahsin | 1210630512 | [2026-02-18](https://panoramax.xyz/#pic=ab2fd6e8-4373-4332-83d8-9e6d03d905bd) | Pale …-Bi Fashion lettering on dark fascia beside a gold patterned vertical panel on the left.

### South

Shop | Street or area | Host | Panoramax | Visible details and limits
---|---|---|---|---
[Mon Amour](https://www.openstreetmap.org/node/4975622448) | Rruga e Elbasanit | 562090448 | [2026-02-27](https://panoramax.xyz/#pic=d67f3f94-e0af-4cc0-b60d-2ff42ba7ec62) | Mon Amour script and smaller PASTICERI lettering in white above the dark entrance, next to Intesa on Rruga e Elbasanit. Identity clear in this and adjacent frame 91888f75-b197-452e-b780-2bd684ec2ffd.
[Menza Kolonat](https://www.openstreetmap.org/node/3883747701) | Qyteti Studenti | 344111039 | [2026-03-25](https://panoramax.xyz/#pic=14cadcd2-edc1-455d-a19a-4bfde5df0547) | Menza Kolonat at Qyteti Studenti. Grey oval with tall white KOLLONAT lettering on a cream stone pier. Deep green metal frames under tall arches. The lettering differs slightly from the map spelling.
[Bistro Pizzeria](https://www.openstreetmap.org/node/4630864889) | Pjetër Budi | 542599465 | [2026-03-25](https://panoramax.xyz/#pic=cd044790-ea56-437b-b447-2856b4555a39) | Bistro Pizzeria on Pjetër Budi. White BISTRO and PIZZERIA lettering on a charcoal corner fascia. Round white sign with a red cap, dark metal rails above.
[Otium,#1/576](https://www.openstreetmap.org/node/4967210421) | Rruga Sami Frashëri | 256328734 | [2026-02-27](https://panoramax.xyz/#pic=147669de-2181-4147-9740-047b80499480) | Otium Restaurant, white mixed-case type on black projecting board under a scalloped oxblood canopy. Warm lights and planting at the steps. Photo confirms Otium, the suffix in the mapped label is absent from the visible sign.
[cryptic haute parfumerie](https://www.openstreetmap.org/node/13938507253) | Rruga Vaso Pasha | 346578040 | [2026-02-27](https://panoramax.xyz/#pic=3067ab4b-2517-4209-b772-f6b43f8a2e2c) | A dark plum square projecting sign on the right reads cryptic in fine pale lettering below a pale symmetric ornament. Confirmed by the local sequence toward the Shein bay.
[Qebaptore Gjakova](https://www.openstreetmap.org/node/13938507254) | Rruga Vaso Pasha | 346578040 | [2026-02-27](https://panoramax.xyz/#pic=3067ab4b-2517-4209-b772-f6b43f8a2e2c) | Right-hand red fabric canopy with pale GJAKOVA lettering beside the dark projecting cryptic board. The awning supports the palette, the sign behind it is obscured.
[Shein](https://www.openstreetmap.org/node/13938507262) | Rruga Vaso Pasha | 346578040 | [2026-02-27](https://panoramax.xyz/#pic=3067ab4b-2517-4209-b772-f6b43f8a2e2c) | SHEIN is legible in heavy white capitals on the dark burgundy fascia beside the red Amvivo board.
[Tobacco](https://www.openstreetmap.org/node/13938507259) | Rruga Vaso Pasha | 400645218 | [2026-02-27](https://panoramax.xyz/#pic=3067ab4b-2517-4209-b772-f6b43f8a2e2c) | White TOBACCO lettering and round pale emblem on a black fascia across the street from SHEIN. Also a vertical dark board. The position is inferred from the consecutive shop order.
[Celular.al](https://www.openstreetmap.org/node/13938485795) | Rruga Vaso Pasha | 346578040 | [2026-02-27](https://panoramax.xyz/#pic=0cc1f5b7-b3f7-461e-84f7-878fba1b59a0) | The right side of the corner has the Celular lettering and concentric emblem in raised white with a red accent on a slate grey sign. Exact end of lettering partly covered by adjacent awning.
[La Nocciola](https://www.openstreetmap.org/node/11210297895) | Bllok | 400647872 | [2026-02-27](https://panoramax.xyz/#pic=0cc1f5b7-b3f7-461e-84f7-878fba1b59a0) | La Nocciola name confirmed in dark script on a cream outlined plaque set against a warm brown fascia, on the corner across from the pharmacy. Precise door location unresolved.
[Tomtom](https://www.openstreetmap.org/node/9124949018) | Rruga Abdyl Frashëri | 401110994 | [2026-02-27](https://panoramax.xyz/#pic=fea6de92-e2ec-44df-9ff5-ee9570aef1ac) | Tomtom at the junction on Abdyl Frashëri. The visible COFFEE BAR lettering and partial name are gold on a charcoal wraparound band with a narrow gold border. Complementary view in 20c3e834-02b0-40d2-b03d-8b1c62337b7d.
[Optika 1](https://www.openstreetmap.org/node/9124946421) | Rruga Vaso Pasha | 346578038 | [2026-02-27](https://panoramax.xyz/#pic=28a84023-b84b-4e37-ae13-a6ade25e09de) | OPTIKA with a circled 1, clearly legible in raised light bronze lettering on black. Thin pale strip beneath, dark glazing below.
[Rental Zone](https://www.openstreetmap.org/node/13938507251) | Rruga Vaso Pasha | 346578038 | [2026-02-27](https://panoramax.xyz/#pic=28a84023-b84b-4e37-ae13-a6ade25e09de) | RENTAL ZONE letterboard with visible ZONE in white against black, red end panel, bright car pictogram and MAKINA ME QERA on the window below. Left letters partially obscured.

### West

Shop | Street or area | Host | Panoramax | Visible details and limits
---|---|---|---|---
[Leka Flowers](https://www.openstreetmap.org/node/10860300032) | Rruga Gjergj Legisi | 655089652 | [2026-03-02](https://panoramax.xyz/#pic=7c9ed889-7ae3-46bb-a2df-f0ee367f8eee) | Clear Leka Flowers sign with narrow white capitals on two lines and a red flower on a black panel behind metal railings.
[Domi Camera Store](https://www.openstreetmap.org/node/11386157573) | Rruga e Durrësit | 736296398 | [2026-02-13](https://panoramax.xyz/#pic=6a9d4333-dd6f-4016-8e07-4045ad7694e8) | DOMI in red followed by white CAMERA lettering on a near-black fascia beside the souvenir shop. The end of STORE is obscured.
[Pizza Hut](https://www.openstreetmap.org/node/11667270313) | Rruga Milan Shuflaj | 561653692 | [2026-02-13](https://panoramax.xyz/#pic=fe62cf3f-43fc-4e22-95dc-593402f4cdbb) | Corner shop with white Pizza Hut script on charcoal and a broad red band over the glazing. The start of the name is partly obscured by a tree.
[Tirana Cycles](https://www.openstreetmap.org/node/11194357648) | Rruga Mine Peza | 576872659 | [2026-02-13](https://panoramax.xyz/#pic=17758234-8859-4af8-a470-9a1113250e39) | TIRANA CYCLE in tall pale capitals across a dark reflective panel, with a green mark on the left above a roller shutter. The last letter is unclear.
[dilvin](https://www.openstreetmap.org/node/11194375456) | Rruga Mine Peza | 576872659 | [2026-02-13](https://panoramax.xyz/#pic=df044fe7-69f1-4b23-af9f-96bf6f605a18) | Clearly legible lowercase white dilvin sign on a black ribbed panel above a broad glazed fashion display.

## Additional street surveys

The next 18 bays use visual cues from 16 street photographs by **IrdiIs** on
[Panoramax](https://panoramax.xyz/) under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
The dates below are capture dates. Colours are estimates under the light in each photograph.
For Mulliri and Past'el, small projecting or vertical signs inform the palette of
the existing horizontal fascia. The observations do not establish the dimensions
of the whole building. Digitalb keeps its current opening and clearances.
Unlabelled streets remain blank in the business directory.

| Street in game | Shop | Map record | Street photograph | Reference cues |
| --- | --- | --- | --- | --- |
| Rruga Don Bosko | Someg | [4603925344](https://www.openstreetmap.org/node/4603925344) | [2026-02-22](https://panoramax.xyz/#pic=18d10906-8f4e-4570-8a75-02833070e944) | White SOMEG and smaller bakery lettering on a charcoal corner fascia above warmly lit windows, with a pharmacy cross farther down Don Bosko. |
| Rruga Don Bosko | Golden Day | [4602213930](https://www.openstreetmap.org/node/4602213930) | [2026-02-22](https://panoramax.xyz/#pic=1c2066ff-806c-4a03-82d3-c5e866c0f65b) | Golden Day in illuminated gold letters on a near-black sign with a short lit underline, opposite the yellow supermarket below Vizion Plus. |
| Rruga Don Bosko | Fish Time | [5527361816](https://www.openstreetmap.org/node/5527361816) | [2026-02-22](https://panoramax.xyz/#pic=63e7cc73-73fc-47fb-8098-405bd6189300) | Cyan-white italic FISH TIME lettering above a violet strip on a dark fascia beside the red Porkito sign. |
| — | Porkito | [13938507205](https://www.openstreetmap.org/node/13938507205) | [2026-02-22](https://panoramax.xyz/#pic=52bc3f6a-c26b-46b6-8870-7711a9b53711) | Rounded glowing red Porkito lettering on a pale fascia immediately beside the violet strip of Fish Time. |
| — | Trinity | [6905101625](https://www.openstreetmap.org/node/6905101625) | [2026-02-13](https://panoramax.xyz/#pic=12932179-238f-4c0c-b3c6-470e5ea2345f) | Silver italic Trinity lettering with a red flower on black above a yellow doorway, beside an ivy-covered wall and menu. |
| Rruga e Barrikadave | Intermedica | [7783418506](https://www.openstreetmap.org/node/7783418506) | [2026-02-18](https://panoramax.xyz/#pic=1c2e4807-ebc6-44cf-8a7e-4a99998a4bb2) | Raised pale turquoise INTERMEDICA letters repeated across two sides of blue-green glazing below silver louvres, with a circular cross emblem. |
| Rruga e Barrikadave | The corner | [7791420184](https://www.openstreetmap.org/node/7791420184) | [2026-02-17](https://panoramax.xyz/#pic=a4f90e45-0426-4a01-b051-be377dcd6cab) | Light Corner letters under a faded wine-coloured scalloped awning beside a vertical tobacco sign at the crossing. Cream exchange and blue awnings follow. |
| Rruga Xhanfize Keko | Neptun | [4928682124](https://www.openstreetmap.org/node/4928682124) | [2026-03-05](https://panoramax.xyz/#pic=7d11d49c-a82f-4674-aa3e-862e20990f6f) | Bold white NEPTUN with a red underline on a deep blue panel beside horizontal silver slats below blue glazing. |
| Rruga Kujtim Laro | Vodafone | [6806537476](https://www.openstreetmap.org/node/6806537476) | [2026-02-13](https://panoramax.xyz/#pic=37cd92b3-c085-4727-b6e2-4dd09e29d4a9) | White lowercase vodafone on a red fascia and a lighter red fabric awning between a produce stall and Phone.al. |
| Rruga Xhanfize Keko | Rossmann & Lala | [6812457394](https://www.openstreetmap.org/node/6812457394) | [2026-03-05](https://panoramax.xyz/#pic=7655310f-4a62-4e32-a5de-3abcfc312d25) | Red ROSSMANN & LALA capitals on a pale fascia with red entry framing beneath a separate purple upper-storey banner. |
| Rruga e Elbasanit | Sibuej | [5243428553](https://www.openstreetmap.org/node/5243428553) | [2026-03-04](https://panoramax.xyz/#pic=c82469cf-35d4-4955-8916-7ae750929f6c) | Raised white SIBUEJ and smaller fast-food lettering on a black rectangular panel above a narrow red trim, below a large upper-storey advert. |
| Rruga e Elbasanit | Digitalb | [5419136500](https://www.openstreetmap.org/node/5419136500) | [2026-02-16](https://panoramax.xyz/#pic=e7427969-0fd8-4ab6-854a-496d2655a1d0) | White Digitalb lettering and emblem on a red fascia between a pink shop and a closed grey tobacco shutter. |
| Rruga e Elbasanit | Exchange | [5419136498](https://www.openstreetmap.org/node/5419136498) | [2026-02-16](https://panoramax.xyz/#pic=e7427969-0fd8-4ab6-854a-496d2655a1d0) | Gold EXCHANGE on a dark grey fascia immediately beside the tobacco shutter and opposite the red brick building. The one-way sign partially covers the first letter. |
| Rruga e Elbasanit | Daja | [5419157098](https://www.openstreetmap.org/node/5419157098) | [2026-03-04](https://panoramax.xyz/#pic=faab1c8d-8db3-4750-b764-39e232166a72) | White DAJA and green FARMACI in relief on charcoal beside a lit pharmacy cross. A parking sign partially overlaps the lettering. |
| Rruga e Elbasanit | Deutsch Color | [5323958538](https://www.openstreetmap.org/node/5323958538) | [2026-03-04](https://panoramax.xyz/#pic=2e360a02-0338-4e08-884d-756992257716) | Black DEUTSCH and yellow COLOR on a black inset across a bright yellow fascia at the end of the block. A pharmacy cross projects at the left edge. |
| Rruga e Elbasanit | Mulliri | [9164480826](https://www.openstreetmap.org/node/9164480826) | [2026-03-04](https://panoramax.xyz/#pic=2e360a02-0338-4e08-884d-756992257716) | A round projecting Mulliri Vjeter sign in brown on cream to the right of the trees, adjacent to horizontal timber slats with diamond details. Large fascia not visible. |
| Rruga e Kavajës | Past'el | [12497087163](https://www.openstreetmap.org/node/12497087163) | [2026-02-13](https://panoramax.xyz/#pic=390e670f-05a6-4af6-9e20-56a84c551e1c) | Vertical white Past lettering and round black-and-white Past’el emblems on a dark pier under the green Garden Shopping sign. Lower letters partly hidden by parked vehicles. |
| Rruga Reshit Petrela | Argjendari | [7788408029](https://www.openstreetmap.org/node/7788408029) | [2026-02-15](https://panoramax.xyz/#pic=fe400522-9d7d-4456-9a27-8eed3de1df1e) | Yellow ARGJENDARI on the dark fascia and curved Argjendari lettering on the glass beside a bright blue pharmacy cross. |

## Finding the shops in the games

Open the full city map in Tirana 27 or Racing. Search for a name, type or
street, for example `One Dibres` or `farmaci Elbasanit`. Under Places, select
a category to see its markers. Tap the category again to return to the
unfiltered search. Distance is measured in a straight line. Routes depend
on the game presenting the map. Saved places keep their user-entered
name and coordinates when the directory is reloaded.

The current directory has 3,001 named locations. Of those, 2,097 carry a
street name, covering 398 distinct street labels. The other 904 can still
be found by name or type. These counts reflect the game data. Only the
138 shopfront finishes listed here have this specific photo review.

| Category | Locations |
| --- | ---: |
| Cafés | 575 |
| Food | 679 |
| Markets | 508 |
| Health | 279 |
| Shopping | 589 |
| Services | 371 |

The directory uses the same reviewed sites and building anchors as the
renderer. It suppresses duplicate tenants and separately mapped financial
services. The atlas keeps the bank and ATM layer. Each category shows up to
18 spaced markers plus the selection. Locations hidden by this spacing
remain searchable. Panning changes the local list without moving the shops.

Where a shop has a display and recorded hours, the sign backlight follows
its simulated shutter. Unknown hours and posters retain their normal light.
Only the emissive term varies. The signs use one extra float per instance
in their existing batch. The game clock and its schedules are for gameplay.

## Laprakë, Fresk, Wilson and the western and northern streets

These 17 shopfronts use 12 photographs by **IrdiIs** on
[Panoramax](https://panoramax.xyz/) under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
The colours are estimates. The game keeps its horizontal fascia for Emili
where the photograph shows vertical panels. Pet Shop and Boom Boom use
the readable text on the boards while the map keeps the full source names.
The Le Bon corner keeps the existing bay orientation. Its branch name
does not establish which street the door faces.

| Street in game | Shop | Map record | Street photograph | Reference cues |
| --- | --- | --- | --- | --- |
| Rruga Gjergj Legisi | Esseal | [10860326973](https://www.openstreetmap.org/node/10860326973) | [2026-03-02](https://panoramax.xyz/#pic=1e8bf498-9ac2-46a1-a6c0-20f26da11a0d) | Red stylised Esseal and smaller green supermarket lettering on a black panel. The white bay behind has green and red stripes, beside Théros and under Fitbulls. |
| Rruga Gjergj Legisi | Théros | [10860326974](https://www.openstreetmap.org/node/10860326974) | [2026-03-02](https://panoramax.xyz/#pic=1e8bf498-9ac2-46a1-a6c0-20f26da11a0d) | Gold THÉROS lettering on dark glass immediately to the left of Esseal, with a red strip running above both bays. |
| — | Salon Fabiano | [11194357897](https://www.openstreetmap.org/node/11194357897) | [2026-02-13](https://panoramax.xyz/#pic=010d5bbf-fa09-4ba2-bf0a-94be302a4ad1) | Thin pale SALOON with much smaller FABIANO and scissors on a black sign. The name is repeated on the frosted door beside a barber pole. |
| Rruga Muhamed Deliu | Emili | [6806133925](https://www.openstreetmap.org/node/6806133925) | [2026-02-20](https://panoramax.xyz/#pic=0ed89525-6c5a-4f5d-a8e1-2af976e29681) | Vertical EMILI lettering on twin black panels on each side of a glazed entrance below the Premium dental balcony. Small amber lettering below. |
| — | Valerio Shop | [11511437380](https://www.openstreetmap.org/node/11511437380) | [2026-02-24](https://panoramax.xyz/#pic=1adf9a7d-165a-4d91-a001-40298f0b99f6) | Pale lettering on a wine-red Valerio Shop projecting panel above a red decorated entrance between a dark exchange booth and the yellow pet shop. |
| — | Pet Shop Kristi | [11511437381](https://www.openstreetmap.org/node/11511437381) | [2026-02-24](https://panoramax.xyz/#pic=1adf9a7d-165a-4d91-a001-40298f0b99f6) | Dark red PET SHOP on a yellow panel directly between Valerio and Boom Boom. The suffix is indistinct, so the position in that row is part of the match. |
| — | Boom Boom 600L | [11511437382](https://www.openstreetmap.org/node/11511437382) | [2026-02-24](https://panoramax.xyz/#pic=1adf9a7d-165a-4d91-a001-40298f0b99f6) | Boom Boom in cream script on a black panel with a small gold edge and lettering below, immediately to the right of the yellow pet shop. Price suffix not confirmed. |
| Rruga Myslym Shyri | Farma Net Albania | [6886477077](https://www.openstreetmap.org/node/6886477077) | [2026-02-13](https://panoramax.xyz/#pic=4c9ea809-ffaa-4f8e-97fd-2f7cce68feec) | Lit pale blue FarmaNet and smaller green ALBANIA on dark glazing next to Smell Time and an illuminated cross. Part of the name is behind a tree. |
| Rruga Myslym Shyri | Luara | [11987175338](https://www.openstreetmap.org/node/11987175338) | [2026-02-13](https://panoramax.xyz/#pic=4c9ea809-ffaa-4f8e-97fd-2f7cce68feec) | Narrow gold LUARA letters with a wheat detail on charcoal, accompanied by a yellow line. Smell Time and FarmaNet are visible to the left. |
| Rruga Myslym Shyri | Intersport | [6841226786](https://www.openstreetmap.org/node/6841226786) | [2026-02-13](https://panoramax.xyz/#pic=c626eabe-8136-49ff-a552-37130ffb512d) | Red INTER and blue SPORT on a white sign over a deep red portal below tall reflective glazing. The wording also appears on the poster alongside. |
| — | Wow Juice | [9951308543](https://www.openstreetmap.org/node/9951308543) | [2026-02-13](https://panoramax.xyz/#pic=61e5231e-da54-4a19-adbc-53067489a6d2) | Green WOW lettering with a fruit motif and red fresh juice wording on an off-white panel beside a green script sign. |
| Rruga Abdyl Frashëri | Mr. Chicken | [4631490290](https://www.openstreetmap.org/node/4631490290) | [2026-02-27](https://panoramax.xyz/#pic=6e3a8c37-3ade-4135-954f-e811ee18083e) | Red script Mr. Chicken on a dark fascia to the left of the red entrance with TUMI on the glass. A road sign stands on the pavement in front. |
| Rruga Myslym Shyri | Imi Farma | [4539916532](https://www.openstreetmap.org/node/4539916532) | [2026-02-13](https://panoramax.xyz/#pic=d447e164-eef3-4044-ba61-3d83928e72f3) | Raised green Imi Farma lettering on white with a lime strip, next to an illuminated green cross and the grey Someg bakery awning. |
| Rruga Mine Peza | Le Bon Tirana "Mine Peza" | [6369831134](https://www.openstreetmap.org/node/6369831134) | [2026-02-13](https://panoramax.xyz/#pic=a869eb0d-7bc1-49b2-a38c-c29ef838197d) | Amber LÉ BON lettering repeated on black above full-height glazing at the Mine Peza corner, with black pavement railings. No branch suffix on the board. |
| — | SmartMobile | [10977224205](https://www.openstreetmap.org/node/10977224205) | [2026-02-13](https://panoramax.xyz/#pic=4adfed41-63d5-4465-8c5b-2ffb33b20f65) | Yellow SM logo with stacked SMART MOBILE text on black immediately before the diamond sign for Deni. |
| Rruga e Durrësit | Argjendari Deni | [7238449897](https://www.openstreetmap.org/node/7238449897) | [2026-02-13](https://panoramax.xyz/#pic=4adfed41-63d5-4465-8c5b-2ffb33b20f65) | Light copper DENI and a diamond outline on a black fascia beside the yellow SmartMobile board. A pale scalloped awning runs below. |
| Bulevardi Zogu i Parë | Orange Farmaci | [5922575589](https://www.openstreetmap.org/node/5922575589) | [2026-02-13](https://panoramax.xyz/#pic=b3126e9e-36c7-4859-bf08-7d233624a28c) | Raised coral ORANGE FARMA lettering and flower emblem on the dark band next to Conad. Seen at the right edge of the frame, final letters cropped. |

## One market facade per site

The eastern stall batch previously placed a second full-height Blender
facade over the shallow neighbourhood model. Its red panel obscured
the Esseal sign in Laprakë. Of the 362 reviewed market stall candidates,
291 share a source ID with a recovered supermarket, convenience store or
produce frontage. These sites now use their neighbourhood windows, sign
and entrance alone. The 71 remaining sites keep their standalone Blender
stalls. This uses exact site IDs so neighbouring shops on a single block
can still have different models. The count refers to mapped game records.
The visual check at Esseal used the same 3D camera before and after.

## Don Bosko, Wilson, Kavajës and Dibrës

The 13 signs below use [Panoramax](https://panoramax.xyz/) street photographs by
**IrdiIs** (February 2026) and **Robot8A** (Neranxi, October 2023),
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
The colours, lettering and small marks are estimates for the existing panels.
The source notes include surrounding objects for identification. The model
keeps its existing openings, canopy spans and flat sign faces, even where the
photo shows a curved corner. Upper storey signs and ambiguous orientations
were excluded. The photographs establish the appearance at capture time.

| Street in game | Shop | Map record | Street photograph | Reference cues |
| --- | --- | --- | --- | --- |
| Rruga Don Bosko | Big Market | [11541727690](https://www.openstreetmap.org/node/11541727690) | [2026-02-22](https://panoramax.xyz/#pic=63e7cc73-73fc-47fb-8098-405bd6189300) | Red BIG and blue market on a pale sign directly to the right of Fish Time with a red glow over the door. The latter part is less sharp. |
| Rruga Don Bosko | Big Gjiro | [4603856736](https://www.openstreetmap.org/node/4603856736) | [2026-02-22](https://panoramax.xyz/#pic=70631e92-291e-4c34-875b-0d2562ef8ee6) | Luminous red-orange BIG and green GJIRO above a white line of text, on the brick frontage next to the bend. A tree stands to its left. |
| Rruga Sami Frashëri | Sophie caffe & snacks | [4477201915](https://www.openstreetmap.org/node/4477201915) | [2026-02-27](https://panoramax.xyz/#pic=25de8292-655d-4756-8e63-01263c4c4f64) | White SOPHIE CAFFE capitals on a black canopy with a tree obscuring the beginning, beside the crossing at Wilson. The snacks suffix is not visible. |
| Rruga Mine Peza | Idea Farm | [11107198647](https://www.openstreetmap.org/node/11107198647) | [2026-02-13](https://panoramax.xyz/#pic=5f05fb8a-a26f-418b-b196-be0bb89a11e0) | White Idea Farm over FARMACI and a fine green rule on black, with a green pharmacy cross. Sky Tour is immediately next door. |
| Rruga Myslym Shyri | Max Optika | [4742866723](https://www.openstreetmap.org/node/4742866723) | [2026-02-13](https://panoramax.xyz/#pic=3cf6f44c-ed42-494f-804e-3e79960f5e0f) | Lowercase white max optika lettering with a red loop between words on a dark curved fascia, repeated on the side. Green ALBA cross alongside. |
| Rruga e Kavajës | Conad | [11418593422](https://www.openstreetmap.org/node/11418593422) | [2026-02-13](https://panoramax.xyz/#pic=6bb9c78d-7a13-40ce-bd40-24dfecc1a3f5) | Raised red CONAD with a yellow flower on a white panel beside the green shopping centre sign on the terracotta building. A tree partly obscures the lettering. |
| — | Delibros | [13972050928](https://www.openstreetmap.org/node/13972050928) | [2026-02-13](https://panoramax.xyz/#pic=9c7ca529-7736-4b69-8db7-6bec320ace9e) | Raised pale DELIBROS caps over a ribbed green band, wood-coloured flanking panels and a red Vodafone sign to the left. |
| — | Bosco Restaurant | [11745271980](https://www.openstreetmap.org/node/11745271980) | [2026-02-17](https://panoramax.xyz/#pic=b9f88b13-67c6-4728-bed1-1795576e621b) | Raised gold BOSCO with a red circle at the first O and small black RESTAURANT below on a muted olive-grey wall. Three black awnings span the frontage immediately beyond Big Market. |
| — | Safeti | [12992137266](https://www.openstreetmap.org/node/12992137266) | [2026-02-15](https://panoramax.xyz/#pic=6ebe5ba0-49a1-4121-bc8e-912a53aae058) | White MARKET SAFETI on the blue corner panel and long strip over the glazed door between a blue doorway and Autoservis Erditi. Small lettering, both faces visible. |
| Rruga Don Bosko | Klarisa Market | [9128751930](https://www.openstreetmap.org/node/9128751930) | [2026-02-18](https://panoramax.xyz/#pic=c8b304dc-6b10-4ee0-bc57-e05284e0ba3e) | Pale Market, smaller name ending in risa and red-yellow symbol on an olive yellow band below VIZION PLUS. The start of the name is behind a post. Also seen from the opposite side in don149. |
| — | Neranxi | [9128749831](https://www.openstreetmap.org/node/9128749831) | [2023-10-29](https://panoramax.xyz/#pic=e15c815c-d148-420b-91c3-d90f21598079) | Deep blue NERANXI with a red initial emblem on cream slats above green ORGANIC MARKET. Earlier photo by Robot8A in October 2023. |
| — | Mon cheri | [13004788916](https://www.openstreetmap.org/node/13004788916) | [2026-02-11](https://panoramax.xyz/#pic=97b64ba1-2038-4f9f-96ee-bd2153ae6030) | Deep red raised Mon Chéri script repeated around the white tiled corner above black framing at a pedestrian crossing. |
| Rruga e Dibrës | Chlò | [6841113815](https://www.openstreetmap.org/node/6841113815) | [2026-02-13](https://panoramax.xyz/#pic=6c75ac83-dfbe-41d1-bcdb-e1baf92dcb66) | Dark narrow Chlò on a small cream moulded portal in the older low row, beside a brick doorway. An air-conditioner projects over the left edge. |

## Fresku, Qyteti Studenti, Blloku, Elbasanit and the ring road

The 15 ground-floor faces below follow [Panoramax](https://panoramax.xyz/)
street photographs by **IrdiIs** from February and March 2026, licensed
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
Lettering, marks and colours are hand-drawn approximations from the street.
The references establish the appearance on the dates linked. They do not
verify exact entrance coordinates or the full width of the facade. The
existing map anchors, curb clearance and window openings remain in use.
The upper-floor salon above a separate pet shop was excluded.

| Street in game | Shop | Map record | Street photograph | Reference cues |
| --- | --- | --- | --- | --- |
| Rruga Sotir Caci | Alna | [6806581242](https://www.openstreetmap.org/node/6806581242) | [2026-02-20](https://panoramax.xyz/#pic=5026cc41-e1d4-46bb-9fbd-3ce8431d1539) | Red Alna script with a dark outline above sand-coloured awnings next door to Barber Class. Vertical white ALN lettering also visible below. |
| Rruga Pjetër Budi | Sushi Dragon | [8039908385](https://www.openstreetmap.org/node/8039908385) | [2026-02-24](https://panoramax.xyz/#pic=7ddd92b0-d6c3-4240-bff2-cf78e2fde3e5) | Large salmon SUSHI DRAGON on a black board over a recessed entrance in the brick corner building. A light curled mark separates the words. |
| Rruga Brigada VIII | Cotonella | [12122764210](https://www.openstreetmap.org/node/12122764210) | [2026-02-27](https://panoramax.xyz/#pic=95653598-80ac-4db7-a337-452d2bf6f5f4) | Raised white COTONELLA on black above striped fabric just to the left of the wood-tone Senso Unico sign. |
| Rruga Brigada VIII | Sensation | [12122764207](https://www.openstreetmap.org/node/12122764207) | [2026-02-27](https://panoramax.xyz/#pic=98af3051-9003-4fa6-839a-33cc3518b697) | White handwritten Sensation with horizontal rules and small pale type on a deep charcoal projecting awning next to a yellow frame. |
| Rruga e Elbasanit | Vodafone | [6810072931](https://www.openstreetmap.org/node/6810072931) | [2026-02-16](https://panoramax.xyz/#pic=58833763-ba99-4f52-ae85-2d0950463de8) | White lowercase vodafone with the white circular mark on a red fascia, directly adjacent to the purple One shop. The red board continues beyond frame. |
| Rruga e Elbasanit | One | [9128749737](https://www.openstreetmap.org/node/9128749737) | [2026-02-16](https://panoramax.xyz/#pic=58833763-ba99-4f52-ae85-2d0950463de8) | Purple panel with white one and orange accent, plus a square projecting mark. Sits immediately between Vodafone and the black storefront with a green sign. |
| Bulevardi Bajram Curri | coco | [12071372066](https://www.openstreetmap.org/node/12071372066) | [2026-02-12](https://panoramax.xyz/#pic=d8952e65-9de2-4c7b-acba-ace062ab070a) | Raised black lowercase coco on a cream stone frontage above narrow black framing, immediately beside a faded brown awning. |
| Rruga Brigada VIII | Senso Unico | [12122764209](https://www.openstreetmap.org/node/12122764209) | [2026-02-27](https://panoramax.xyz/#pic=95653598-80ac-4db7-a337-452d2bf6f5f4) | Dark raised SENSO UNICO lettering on a warm wood-coloured panel, next to Cotonella. A tree trunk partly obscures the first word. |
| Rruga Brigada VIII | Jardin | [12122764214](https://www.openstreetmap.org/node/12122764214) | [2026-02-27](https://panoramax.xyz/#pic=48993c3b-10f9-41ef-bdcd-44caf704c544) | Thin dark capitals spelling JARDIN repeated along the valance of the pale canopy above warm lights. A white car partly covers the nearest bay. |
| Bulevardi Bajram Curri | Beautyline | [4790114623](https://www.openstreetmap.org/node/4790114623) | [2026-02-27](https://panoramax.xyz/#pic=9004c965-7e4f-41a9-b3f7-b914550a043d) | White lowercase beautyline on a narrow red fascia beside Credins Bank and a deep brown awning. The right edge is partly covered. |
| Bulevardi Bajram Curri | Aurora | [5327509547](https://www.openstreetmap.org/node/5327509547) | [2026-02-27](https://panoramax.xyz/#pic=fb7f1c7a-03f0-4440-9c19-32af7a7cd1a4) | Gold script Aurora over smaller outlined Fast Food on a very dark sign with a light chef graphic to the left, just past the spice shop. Branches partially obscure the sign. |
| Rruga Brigada VIII | Dou Dou | [12122764215](https://www.openstreetmap.org/node/12122764215) | [2026-02-27](https://panoramax.xyz/#pic=151ec15c-7bbf-489a-a188-c278e7199d28) | Pale handwritten dou over dou on an oval taupe panel against a pale horizontal band, directly to the right of DELIRIUM. |
| Rruga Vaso Pasha | Delirium | [12122764216](https://www.openstreetmap.org/node/12122764216) | [2026-02-27](https://panoramax.xyz/#pic=151ec15c-7bbf-489a-a188-c278e7199d28) | Tall dark raised DELIRIUM on pale cladding with small shadows, beside the pale oval dou dou sign near the end of the Brigada VIII block. |
| — | Infiniti Office | [10905557190](https://www.openstreetmap.org/node/10905557190) | [2026-03-02](https://panoramax.xyz/#pic=4a3bcf6b-3ecd-46cc-b4fd-a19777a858cf) | Tall white KANCELARI and smaller Infiniti on a blue panel. White dots continue down the blue side pillars, next to dark glazing under a tall ribbon of windows. |
| Rruga Asim Vokshi | One | [5807155979](https://www.openstreetmap.org/node/5807155979) | [2026-02-22](https://panoramax.xyz/#pic=0fe27a57-ca38-46ab-b74e-ee6994c41adf) | Illuminated purple One fascia over an orange and violet window graphic next to a dark green board on a rounded corner block. The white and orange mark is clearer in daylight. |

### Keeping the bakery entrance clear

The Alna view in Fresku exposed a second issue shared by stores using the
Blender market kit. The four timber trays and their stock now occupy the left
display bay. Their bases reach the bottom of the kit. A separate detail
layer draws the bread shelf and products above the trays, within the same
bay. The right pane, door pull and sign keep their original positions.
The display is generic game scenery. The photographs document the signs.

### Waiting passengers and park readers

The street, transit and neighbourhood layers pass the seats they actually
draw to one population layer in both games. Their source coordinates,
pavement offsets, race exclusions and selection limits remain authoritative.
People are ambient game details. Observations of real individuals are not
used. Nearby people share six instanced body parts and one contact shadow
batch. The daytime limit is eight people within 48 metres, or three within
26 metres on battery. The evening selection is smaller. Benches are empty
from 23:00 until 05:00 game time. Reduced motion disables the glances.
See the population attribution file for the two character sources and bake
command. No external requests are needed for the book or its pages.

## Wilson, Barrikadave, Vaso Pasha, Durrësit and Elbasanit

These ten street-level signs use [Panoramax](https://panoramax.xyz/) images
by **IrdiIs**, February 2026, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
The lettering, colours and shapes are original approximations. The signs reuse
the existing building, opening and sidewalk clearance. Neither an exact survey
of the entrances nor the current tenancy can be inferred from these images.
Where neighbouring openings appeared in a different order, only one sign in
the pair was used. Parking plates alone were excluded.

| Street in game | Shop | Map record | Street photograph | Reference cues |
| --- | --- | --- | --- | --- |
| Rruga Sami Frashëri | Comodita Home | [10887539101](https://www.openstreetmap.org/node/10887539101) | [2026-02-24](https://panoramax.xyz/#pic=14dfecfc-0ec8-4da4-bfbc-3f44acdce5c3) | White Comodita script and smaller HOME lettering repeated on dark glazing beneath the projecting upper storey. |
| — | Vodafone | [4479412790](https://www.openstreetmap.org/node/4479412790) | [2026-02-24](https://panoramax.xyz/#pic=b99a87a9-1af7-45dd-8c2e-3051819d92d4) | White Vodafone lettering and roundel on a scarlet band beneath a yellow sale banner, with a matching red awning. |
| Rruga Sulejman Delvina | Klisenko | [11511437391](https://www.openstreetmap.org/node/11511437391) | [2026-02-24](https://panoramax.xyz/#pic=9e7cf866-3a9a-4c82-a2ae-8691e4496b43) | Raised blue Klisenko letters and a light circular emblem on charcoal above a grey shutter beside the exchange. |
| Rruga e Barrikadave | MFM Barbershop | [13975199320](https://www.openstreetmap.org/node/13975199320) | [2026-02-13](https://panoramax.xyz/#pic=669ea98f-ef5b-44e0-9a58-80e4a37a9179) | Tall pale MFM lettering and small BARBERSHOP line on black, with a striped barber pole beside the glazing. |
| Rruga Vaso Pasha | A Royal Brand | [13938507257](https://www.openstreetmap.org/node/13938507257) | [2026-02-27](https://panoramax.xyz/#pic=89a41ce9-7818-42d1-82d5-2cc35b101246) | Gold crown over A ROYAL BRAND lettering on a flat charcoal panel immediately beside Mastercutz. |
| Rruga Vaso Pasha | Mastercutz | [13938507258](https://www.openstreetmap.org/node/13938507258) | [2026-02-27](https://panoramax.xyz/#pic=071abd0f-8c64-4502-801c-fb791cdfff72) | Narrow silver MASTERCUTZ capitals raised on a projecting dark rectangular panel above a striped barber pole. |
| Rruga Vaso Pasha | Billionaire Turkish Salon | [13938485798](https://www.openstreetmap.org/node/13938485798) | [2026-02-27](https://panoramax.xyz/#pic=73e553de-75ff-4850-89cd-1b6ba81f1cc4) | Black decorative Billionaire script and small TURKISH SALON on gold beside a yellow exchange sign, partly screened by a taxi sign. |
| Rruga e Elbasanit | Mon Cheri coffee shop | [4557811617](https://www.openstreetmap.org/node/4557811617) | [2026-02-27](https://panoramax.xyz/#pic=fbc9d4b7-c90c-496f-b119-b17876a7d343) | Pale Mon Cheri Coffee Shop script with a dark red outline along the burgundy awning above a raised terrace and amber lamps. |
| Rruga e Durrësit | Zen diamond | [9128749469](https://www.openstreetmap.org/node/9128749469) | [2026-02-13](https://panoramax.xyz/#pic=d7ea4994-3877-4b49-b4f7-8a4f72abcabe) | Angular white ZEN letters above a small red diamond strip on both faces of a charcoal corner fascia under a yellow apartment block. |
| Rruga Vaso Pasha | Pure Perfume | [13938485799](https://www.openstreetmap.org/node/13938485799) | [2026-02-27](https://panoramax.xyz/#pic=f1ce0f4e-4e64-4fea-8ef8-5fac0313878e) | Illuminated warm gold Pure Perfume script on a dark fascia beside helma blloku, with recessed warm lights underneath. |

## Ten signs from nine street photographs

These views by **IrdiIs** on [Panoramax](https://panoramax.xyz/) were captured
in February 2026 and published under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
The artwork is drawn locally. It approximates the visible lettering, shapes
and colours on the original shop bays. Projecting signs are interpreted on
the existing fascia to preserve sidewalk clearance. A dash means the site
has no street label in the game. These observations do not verify current
tenancy or building dimensions.

| Street in game | Shop | Map record | Street photograph | Reference cues |
| --- | --- | --- | --- | --- |
| Rruga Vaso Pasha | Cihan Hair Palace | [13938507231](https://www.openstreetmap.org/node/13938507231) | [2026-02-27](https://panoramax.xyz/#pic=fabd77f0-7a6e-473f-812e-a00f16ae2fa6) | Projecting dark sign with interlocked gold CIHAN capitals above a separate white Hair Palace line. |
| Rruga Vaso Pasha | Chicnest | [13938507237](https://www.openstreetmap.org/node/13938507237) | [2026-02-27](https://panoramax.xyz/#pic=fabd77f0-7a6e-473f-812e-a00f16ae2fa6) | Thin pale CHICNEST capitals on a reflective black panel beside the lime Crocs letters and near a green pharmacy cross. |
| Rruga Myslym Shyri | Hagel | [4191934275](https://www.openstreetmap.org/node/4191934275) | [2026-02-13](https://panoramax.xyz/#pic=f7b0ab6f-6c4a-4c5b-a08f-ae5361ac0ad7) | Narrow dark red HAGEL letters on a light panel under a continuous dark lintel and tall windows next to a yellow PLANET sign. |
| — | Premium Mobile Store | [13448111097](https://www.openstreetmap.org/node/13448111097) | [2026-02-18](https://panoramax.xyz/#pic=d6e23312-f2c6-4ada-ad2d-ce792509e7ca) | Raised amber premium and smaller mobile lettering with a stepped light strip on a dark brown fascia, next to the white 3D Grafi lettering. |
| Rruga e Elbasanit | Elinikon | [2713944531](https://www.openstreetmap.org/node/2713944531) | [2026-02-16](https://panoramax.xyz/#pic=2134b124-4a18-4217-b43a-5b55f42128c2) | Cream oval panel with dark ELINIKON capitals on a graphite canopy above large glass panes near a zebra crossing. |
| Rruga e Elbasanit | Papirus | [4717361804](https://www.openstreetmap.org/node/4717361804) | [2026-02-16](https://panoramax.xyz/#pic=754ce478-e95f-462a-998e-7772f8b28be9) | White serif PAPIRUS letters on the dark angled band turning into the KANCELARI fascia beside the orange shop. |
| Rruga e Dibrës | Pronatyra MD | [6841113813](https://www.openstreetmap.org/node/6841113813) | [2026-02-15](https://panoramax.xyz/#pic=7f652045-63e7-4023-aed2-323f84990acf) | White tree and Pronatyra lettering plus a yellow framed MD block on a green projecting sign above stacked green strips. |
| — | Auto aksesorë | [7788408030](https://www.openstreetmap.org/node/7788408030) | [2026-02-22](https://panoramax.xyz/#pic=18a949cd-d57d-465a-a5e6-64dcd8d49498) | Dark AUTO AKSESOR lettering on a warm tan board above a narrow window displaying wheel covers beside a shuttered shop. |
| Rruga e Kavajës | Atlete.Gjermane21 | [11495576827](https://www.openstreetmap.org/node/11495576827) | [2026-02-13](https://panoramax.xyz/#pic=2848efbb-7be8-4acc-87d6-4384a7471e5e) | White atlete.gjermane lettering beside a small pink social icon on a black panel, with a yellow vertical strip by the glass. |
| Rruga Mine Peza | Ujësjellës Kanalizime Tiranë Sh.a. | [10960664798](https://www.openstreetmap.org/node/10960664798) | [2026-02-13](https://panoramax.xyz/#pic=0f62c124-4bf1-47ac-8e97-a31c560f1e2c) | White wave symbol and UKT on a bright blue projecting square beneath the taller blue panel by the shop entrance. |

## Twelve signs from ten street photographs

Photographs by **IrdiIs** on [Panoramax](https://panoramax.xyz/) from February
and March 2026, published under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
The signs use original drawing commands on the existing bays. Letterforms
and colours are approximations. Only the legible part of 3D Grafi is shown.
The three Kavajës signs are matched by their sequence and neighbouring shops.
Their camera points are approximately 57–68 m from the mapped shop bays.
A dash indicates a missing street label in the game. The photographs do
not establish the dimensions of a building or whether a tenant has changed.

Separately, 177 sites use new stock displays based on their recorded trade.
The two planes show illustrative merchandise and fixtures. Interior layouts
and inventories have not been verified from photographs.

| Street in game | Shop | Map record | Street photograph | Reference cues |
| --- | --- | --- | --- | --- |
| — | Grafi Dentare Brryli | [10654126117](https://www.openstreetmap.org/node/10654126117) | [2026-02-18](https://panoramax.xyz/#pic=d6e23312-f2c6-4ada-ad2d-ce792509e7ca) | White 3D Grafi lettering on charcoal with a red line of smaller text. The sign sits immediately left of Premium Mobile on the same building. The final letters are obscured. |
| — | Menza Marion | [3883759251](https://www.openstreetmap.org/node/3883759251) | [2026-03-25](https://panoramax.xyz/#pic=d0fa2346-1a79-444a-a2be-c7cab4673231) | Rose Marion script on a cream panel under smaller capitals. Two lamps sit above the sign high on the grey facade, above a strip of blue windows and a round Pepsi sign. |
| Rruga Shkelqim Fusha | Big Market | [6026620788](https://www.openstreetmap.org/node/6026620788) | [2026-02-15](https://panoramax.xyz/#pic=0469e954-318f-4735-8857-7d6ebce97ec3) | Large red BIG and smaller blue market on a white panel between red uprights. A red shopping bag outline repeats on the wall beside the steps. |
| Rruga Vaso Pasha | Vita Style | [13938507263](https://www.openstreetmap.org/node/13938507263) | [2026-02-27](https://panoramax.xyz/#pic=ce4ee5be-6885-4ac4-8cd6-ba55049e2f5e) | Pale italic Vita Style on a dark panel with clothing sizes listed below, immediately beside Celular.al under the Vaso Pasha street sign. |
| Rruga Sulejman Delvina | Mon Cheri | [4506686991](https://www.openstreetmap.org/node/4506686991) | [2026-02-24](https://panoramax.xyz/#pic=b99a87a9-1af7-45dd-8c2e-3051819d92d4) | Mon Chéri in red script with a pale outline, repeated along a brown fascia over a dark awning at the corner facing the Vodafone shop. |
| — | Fiore | [11511437369](https://www.openstreetmap.org/node/11511437369) | [2026-02-24](https://panoramax.xyz/#pic=1a269d14-b046-455e-a8b1-a2a316e6920f) | Tall gold Fiore lettering with serifs on a black rectangular panel with a fine pale edge, directly beside the phone shop. |
| — | mobile shop | [11511437383](https://www.openstreetmap.org/node/11511437383) | [2026-02-24](https://panoramax.xyz/#pic=1a269d14-b046-455e-a8b1-a2a316e6920f) | Lowercase mobile in ivory and shop in red beside a phone outline on black. A warm light strip borders the sign between Boom Boom and Fiore. |
| Rruga e Kavajës | Katrori | [11488166013](https://www.openstreetmap.org/node/11488166013) | [2026-02-24](https://panoramax.xyz/#pic=81160deb-9d17-4301-a98a-cae5da591ece) | Blue KATRORI capitals on a white fascia with an angular red and blue mark at the left, next to the bus stop and a projecting pharmacy cross. |
| Rruga e Kavajës | Tris Optics | [11488166017](https://www.openstreetmap.org/node/11488166017) | [2026-02-24](https://panoramax.xyz/#pic=13a7617a-cd72-44a4-9667-5b8803d67b75) | Raised pink Tris Optics script with a pale outline on a dark band below the larger black and white Vogue Academy panels. |
| Rruga e Kavajës | Outlet_al21 | [11488166019](https://www.openstreetmap.org/node/11488166019) | [2026-02-24](https://panoramax.xyz/#pic=13a7617a-cd72-44a4-9667-5b8803d67b75) | Raised ivory OUTLET.AL.21 lettering on a dark rectangular fascia above glass, between a pharmacy cross and the Tris Optics shop. |
| — | Dublin Pizza | [11548237830](https://www.openstreetmap.org/node/11548237830) | [2026-02-24](https://panoramax.xyz/#pic=d6e8ad5b-07d7-4cf4-8e69-7d5e26b4c36b) | Slanted white DUBLIN PIZZA capitals between two round emblems on a green sign with a pale border. The sign is above a broad awning below a wall-mounted air conditioner. |
| — | UNIC | [11511437387](https://www.openstreetmap.org/node/11511437387) | [2026-02-24](https://panoramax.xyz/#pic=75430f5f-8887-46e6-9f07-0dfd1ecdfc46) | Pale UNIC capitals on a dark grey strip over a corner window, immediately left of the yellow fascia with two narrow shopfronts between it and Fiore. Thin branches cross the lettering. |
