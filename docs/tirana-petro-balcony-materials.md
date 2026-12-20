# Petro Nini Luarasi: balcony material contrast
The two existing upper apartment sections over the Gorenje/Happy Land retail
row (existing game parts `98227869699` and `98227869700`, source OSM way
`1227869699`) keep their pale slabs, dark framing/glazing, and other detail.
Only the three already-meshed opaque apron panels per balcony take a muted
ochre instead of the former pale cream. This is an art match, not a sampled
or measured paint color. Geometry, outline, buildings across the street,
retail, lights and gameplay are untouched. No texture, draw batch or download
is added.

The matte ochre fronts against pale concrete and dark glazing are visible
in IrdiIs's [27 February 2026](https://panoramax.xyz/#pic=7948d8a5-d333-4b74-a4e9-730e76658a2e)
and [4 March 2026](https://panoramax.xyz/#pic=36a700b6-ebe2-429b-83cf-ecc9ec41ce3a)
street frames (Panoramax, CC BY-SA 4.0). The wider March
[approach](https://panoramax.xyz/#pic=9049485d-073b-4d49-816f-1599b3359993)
corroborates the contrast across adjacent panels. No photo pixels are
sampled or included. Road and shell coordinates retain existing OpenStreetMap
attribution.

The focused test reconstructs both real frontages, checks 405 and 270 exported
parts, then restores only the previous apron color for a byte-for-byte
regression comparison against the geometry, order and other colors on
`d9990bd`.

A matched Chromium/SwiftShader staging fixture rendered the actual
`MappedBuildingCells` and `UrbanRoadCells` with 85 mapped buildings in the
scene, identical 390×844 viewpoints, and both cool and warm daylight. Each
pair held 59 draws and 113,802 triangles. No missing resources, WebGL errors,
or added assets were observed. This is not a full gameplay/phone
performance run; the fixture omits the full renderer's actors, trees,
shop-event controllers and user interface.
