# Myslym Shyri and Kavaja shopfronts

The shared street layer now gives two existing rows of stores different shopfront designs. Twelve arterial shops on Rruga Myslym Shyri use a side entrance, two display panes, warmer metal trim and a moulded cornice. Thirty-six arterial shops on Rruga e Kavajës use a broader paired door, transoms, a stone base and colour accents by mapped business type. The Çam junction also has two previously reviewed façades, Burger Heaven and Beautyline. Their existing lettering and finishes now accompany furnished windows and separate handles. Sign planes use a complete three-component scale.

The [arterial registry](tirana-arterial-storefronts.md) supplies the existing positions, widths, public names and business types. The [reviewed corner references](tirana-reviewed-myslym-fronts.md) document the two bespoke fronts. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. New joinery, colours, merchandise and interior layouts are original visual interpretations. These do not identify the current tenants, surveyed doors or actual stock. Anonymous bays still have no label.

Both games use the same instanced storefronts, glass atlas, sign sheets and near-detail budgets. The merchandise in the window shader sits on a separate parallax plane. It fades with distance and follows the existing pane visibility and night lighting. No extra image, third-party design asset, light, collision body or scene layer is loaded. Six previously over-budget food displays elsewhere use the existing close-detail pass for their small countertop items.

From the repository root, run the following checks.

```sh
node --test --test-isolation=none test/tiranaWesternRetail.test.mjs test/tirana-corridor-shopfronts.test.mjs test/tiranaArterialFrontages.test.mjs test/tiranaShopWindows.test.mjs test/tiranaReviewedMyslymFronts.test.mjs
npm run test:navigation --prefix webapp -- ShopWindowLayer
```
