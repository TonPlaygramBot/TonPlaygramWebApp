# Tirana 27: authored supply and loot gesture

- Asset: `PickUp_Table`, Quaternius Universal Animation Library Standard, CC0 1.0.
- [Author's pack](https://quaternius.com/packs/universalanimationlibrary.html) • [Author's distributed ZIP](https://opengameart.org/sites/default/files/universal_animation_librarystandard.zip) • [CC0](https://creativecommons.org/publicdomain/zero/1.0/).
- Input GLB SHA-256: `1b7bf67866360665426bb99e4c71bd619f19b408453c24e30f0c3071601eee5c`. Original duration 25/30 seconds. Sample the authored left-hand and upper-arm world positions from their transform chains at 25 equally spaced phases; store the hand-minus-upper-arm vector relative to its initial value, rounded to five decimals. There is no mesh or full library download in the game.
- Local Battle Royale only. Applied after a supply claim accepts or a successful world loot transaction emits its existing event. Keep the item and right hand where they were; retarget the left hand through the existing rig solver. Both locomotion and cameras remain in control. Sprinting attenuates the gesture; aim, recoil, airborne, vehicle, glide, down or another action suppress it.
