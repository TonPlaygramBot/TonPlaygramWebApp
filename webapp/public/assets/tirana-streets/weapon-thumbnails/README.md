# Weapon picker thumbnails

The picker uses the shipped game models where available. The two equipment slots without geometry use original interface symbols from `scripts/tirana-inventory/`. `sources.json` maps each WebP to its source. Asset credits and licenses remain with the original models, including the Ludo presentation asset.

Reproduce from the repository root with `node scripts/generate-tirana-weapon-thumbnails.mjs` after installing webapp dependencies and preparing the existing weapon assets. Images are 256 × 144 WebP, shown at thumbnail size, with no runtime 3D renderer.
