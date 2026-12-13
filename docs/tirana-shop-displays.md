# Tirana storefront displays

Tirana 27 and Racing share the street-window material. The mapped trade selects a pair of original drawings for each eligible storefront. The drawings illustrate a type of business. They do not document a tenant's actual stock or interior. The placement registry and all branded signs are unchanged.

The city and arterial datasets yielded 697 eligible shopfront IDs in the urban bounds check, including 42 district shops. The neighbourhood dataset adds 294 eligible market inserts and 1,015 eligible Blender shop kits. These 2,006 unique IDs are candidates before track exclusions, ownership checks and visibility budgets. A kit needs to finish loading for its glass to appear.

| Window | City and arterial shops | Example facade x, z |
| --- | ---: | --- |
| Espresso machine, grinder and cups | 142 | Bar Aleanca 124.396, 163.764 |
| Restaurant table, pendants and chairs | 172 | Ulliri City Center −137.832, 34.900 |
| Bread racks and pastry case | 94 | Masati −226.468, 235.317 |
| Stacked fruit crates | 6 | Greengrocer −458.395, −436.619 |
| Grocery shelves and basket | 81 | Big ekspres 236.124, −217.661 |
| Pharmacy and personal care shelves | 95 | Orange 300.305, −70.783 |
| Barber chair and illuminated mirror | 31 | Vini −22.302, −345.386 |
| Bottles and brass taps | 76 | Banka −220.886, −8.466 |

## Rendering and checks

The existing glass draw samples a counter 15 cm behind the glass and shelves at 53 cm. Both move relative to the back wall when viewed obliquely. The last pane in each kit remains the doorway. A second side pane gets just the rear layer. Single-pane or bespoke displays and existing specialty fittings keep their previous finish.

One 1024 × 1024 sRGB texture is generated locally only when an eligible storefront comes within 42 m, or 21 m on battery. The 16 transparent cells share mipmaps with an eight-pixel border per cell. No more draw calls or network requests are required. The normal room stays visible during generation or on image failure. Final disposal releases the image URL, pending work and texture.

Use `node --test --test-isolation=none test/tiranaShopWindows.test.mjs` for trade eligibility, pane bounds and pixel checks. Run `npm run test:navigation --prefix webapp -- --maxWorkers=1 --minWorkers=1 ShopWindowLayer` for deferred loading, shared resources and recycled slots.

A mapped `shop=chemist` gets the shelf layer on both sides of the door and a general retail back room. Only a pharmacy gets the green cross and dispensary counter.
