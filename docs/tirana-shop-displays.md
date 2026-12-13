# Tirana storefront displays

Tirana 27 and Racing share the street-window material. The mapped trade selects a pair of original drawings for each eligible storefront. The drawings illustrate a type of business. They do not document a tenant's actual stock or interior. The placement registry and all branded signs are unchanged.

The city, district and arterial datasets yielded 1,195 eligible shopfront IDs in the urban bounds check. The neighbourhood dataset adds 294 eligible market inserts and 1,017 eligible Blender shop kits. These 2,506 unique IDs are candidates before track exclusions, ownership checks and visibility budgets. A kit needs to finish loading for its glass to appear.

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

The second page adds 498 city, district and arterial windows, plus two neighbourhood shop kits. Their trade comes from the mapped category. The ID selects a stable palette and determines which side of a central doorway gets the featured display.

| Window | City and arterial shops | Example facade x, z |
| --- | ---: | --- |
| Tailor's form, coats and folded clothes | 130 | Deen −164.942, 244.872 |
| Shoes, laces and boots | 17 | FLO −309.054, −58.466 |
| Phones and fitted cases | 118 | Elite Phone −240.424, 20.888 |
| Electronics and computers | 60 | Neptun 395.396, −175.160 |
| Florist with wrapped bouquets | 26 | Floral Art −371.905, −215.575 |
| Beauty, fragrance and cosmetics | 66 | Mon Parfum −267.151, −160.086 |
| Books, stationery and print shops | 45 | Albas 318.594, −29.324 |
| Jewelry and watches | 36 | Zen diamond −267.504, −168.483 |

## Rendering and checks

The existing glass draw samples a counter 15 cm behind the glass and shelves at 53 cm. Both move relative to the back wall when viewed obliquely. The last pane in each kit remains the doorway. A second side pane gets just the rear layer. Single-pane and bespoke displays, including the custom western retail cases, keep their previous finish. Automatically selected phone, book and jewelry cases retain their earlier shelf rendering while the new detail loads or fades with distance. The neutral timber backdrop keeps unrelated groceries and clothes out of these windows.

Each 1024 × 1024 sRGB page is generated locally the first time a shop using that page comes within 42 m, or 21 m on battery. Work yields between pairs of drawings after a soft two-millisecond budget. Each page has 16 transparent cells with eight-pixel borders, uses about 5.33 MiB with RGBA8 mipmaps and is shared by every storefront layer. Neither page adds geometry, draw calls or network requests. The normal room stays visible during generation or on image failure. Final disposal releases image URLs, pending work and textures.

Use `node --test --test-isolation=none test/tiranaShopWindows.test.mjs test/tiranaWesternRetail.test.mjs test/tiranaCentralShopping.test.mjs` for trade eligibility, pane bounds and pixel checks. Run `npm run test:navigation --prefix webapp -- --maxWorkers=1 --minWorkers=1 ShopWindowLayer` for deferred loading, shared resources and recycled slots.

A mapped `shop=chemist` gets the shelf layer on both sides of the door and a general retail back room. Only a pharmacy gets the green cross and dispensary counter.
