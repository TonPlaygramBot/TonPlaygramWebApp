# Field and Night

Both Royale skins adapt [existing local MakeHuman assets](../albanian-forces/ATTRIBUTION.md) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Full author names, upstream asset links and original modifications are listed in that file. Attribution is also embedded in the derivatives.

* MakeHuman Community core, base, skin and skeleton, CC0.
* Elvaerwyn, collared shirt, CC BY.
* Elvaerwyn and Punkduck, cargo trousers, CC BY 4.0.
* Mindfront, leather biker boots, CC BY 4.0.
* MRT, fitted cap, CC0.
* TonPlayGram adaptations, CC BY 4.0.

Run `node webapp/scripts/build-tirana-royale-cast.mjs` to recreate field.glb from army_soldier.glb and night.glb from renea_officer.glb. The offline conversion removes lettering and presentation clips, remaps joints for the shared game skeleton and reduces geometry using meshoptimizer. The two original models are unchanged.
