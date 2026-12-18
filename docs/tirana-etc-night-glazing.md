# Galeria ETC: keep commercial glazing out of apartment lighting
The existing blue curtain wall and spandrels of Galeria ETC (OSM 535208028)
were marked as apartment windows because they shared three material colors
with other facades. The room-grid shader filled big opaque white blocks
after sunset. The Tirana 27 renderer now opts into separate ETC material
keys without apartment emission. Glass palette, geometry, material
roughness/metalness, windows elsewhere and non-opted-in views are unchanged.
The [facade contractor](https://www.metalyapi.com/projects/european-trade-centre)
and [builder](https://edilal.com/en/portfolio-item/european-trade-center-etc/)
show the horizontal blue glazing and terracotta composition; they do not
document room-by-room illumination, so this does not invent overnight lights.

Separate exact-main candidate: single-scene off/on matched pair near Piramida
in Chromium/SwiftShader at 390×844 CSS and 351×759 render buffer, 518 draws
and 628,753 triangles both day and night, zero WebGL/page errors and no
missing assets. Night difference is confined to the existing ETC facade;
daytime visually unchanged (11 out of 266,409 edge pixels differ). The
stacked candidate preserves Finance's separate pane treatment, explicitly
opts in only from Tirana 27, and passes nine facade, Finance and central
architecture tests. No full-game or physical handset performance claim.
