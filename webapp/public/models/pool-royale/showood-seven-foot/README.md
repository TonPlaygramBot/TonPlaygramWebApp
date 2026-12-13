# Showood 7 ft table

Pool Royale constructs this table locally from measured surface profiles. It preserves the original local frames, cushion positions, authored shading normals and UVs. The game applies its own finish library, existing rail markers, pocket hardware and measured collision profile. The lobby and game no longer fetch the 5,337,228-byte model.

## Attribution and changes

The source is the [Showood seven-foot model](https://github.com/ekiefl/pooltool/tree/bce1788cddb7650e3e324439d4fe670723e69332/pooltool/models/table/seven_foot_showood) from Pooltool by Evan Kiefl and contributors, licensed under [Apache 2.0](./POOLTOOL-LICENSE.txt). The TonPlayGram adaptation derives per-axis sample paths, triangulation rules and material roles from the original surfaces. It retains the original bevel texture and omits embedded cloth and wood images superseded by game finishes. The source SHA-256 is `739903da953520d79b144fde3681c3571721b0d4ed586d330f3a1b6c8d90f529`.

## Reproduction

From the repository root, use a separate local copy of that model to rebuild the profile and test it against the original. Ordinary builds require neither this file nor network access to Pooltool.

```bash
node webapp/scripts/build-pool-showood-profile.mjs /path/to/seven_foot_showood.glb
SHOWOOD_GLB_PATH=/path/to/seven_foot_showood.glb node --test test/poolRoyaleProcedural.node.mjs test/poolRoyaleShowoodGeometry.node.mjs
```

The cloth first uses a small sample of the same diagonal weave. A worker refines the colour and relief maps at the selected texture size after the table appears. On browsers without workers the same computation runs in small batches.
