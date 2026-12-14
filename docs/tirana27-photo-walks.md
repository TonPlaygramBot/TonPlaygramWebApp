# Tirana 27 · Zërat e Tiranës

In Free Protest, open **Reportazh → Itineraret**. Choose a walk and tap
**Nis itinerarin**. **Lagjet** still offers individual assignments and the
best pictures from past runs.

| Walk | Stops in one direction |
| --- | --- |
| Përgjatë bulevardit | Piramida → Dajti → Bashkia |
| Në këmbë në qendër | Teatri → Skënderbej → Bashkia |
| Nga lindja në perëndim | Toptani → Bashkia → Skënderbej → Durrësit |
| Shtatë zërat e Tiranës | Piramida → Dajti → Toptani → Bashkia → Skënderbej → Teatri → Durrësit |

The walk starts at the nearer end, using the game's street network. The
distance in the journal estimates a walking route through the stop centres.
Follow the compass on foot or by kart. Park and approach each gathering
on foot to use **Hap kamerën**. Frame the two subjects in turn. The camera
returns to the previous view and the compass picks up the next stop after
a short recap. Pausing holds that countdown. Parking at a marked assignment
keeps Turi on the open street. He can still join a gathering explicitly.

Reopen the journal at the finish. **Krijo faqen me foto** composes this
run's pictures and scores into one JPEG. Tap **Shkarko fotografinë** or
save the image with a long press if supported by the browser. Single
district pages are available under **Lagjet**. The game draws only from
its own canvas. No camera permission or upload is involved. A missing
picture leaves a placeholder. A score-only page has no export button.

A run belongs to the current session. Save the page before changing the
assignment, restarting or leaving. The existing local album keeps each
district's best pair separately in `tirana27.revolucion.press.v1` where
storage is available. Repeat pictures never double the district's sprint
reward within one session and photo walks do not change Story progress.

## Verification

```sh
node --test test/tirana27-revolucion-{photo-walks,reportage,route-map,city-ride}.test.mjs
npm run test:navigation --prefix webapp -- Revolucion.navigation CityPanel.navigation SessionLook.navigation
```
