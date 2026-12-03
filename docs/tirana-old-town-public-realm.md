# 9 Katëshet, Ushtari i Panjohur, Pazari i Ri
This pass is public-realm scenery in the shared Streets and Racing map.
It adds two missing items, without changing collisions or seating layouts.

* The mapped public bicycle parking point [6847572247](https://www.openstreetmap.org/node/6847572247) keeps its exact point and recorded capacity of eight bicycles. Four original two-sided metal stands approximate its generic recorded stand type. The centreline of the nearest named street informs orientation; the asset is not a survey of the hardware. Wall loops and the nearby rack record with missing capacity are held.
* Approximately 4,921 m² of additional original stone-sett texture cover the northern market apron after clipping against the archived [market polygon](https://www.openstreetmap.org/way/480510821), current canonical roads, roofs, and any racing ribbon. The market tag is `surface=sett`; [the municipality](https://tirana.al/pika-interesi/pazari-i-ri) and [the architectural catalogue](https://tiranatriennale.com/pages/building.html?id=pazari-i-ri) independently document the realized market. The new apron excludes the existing blue-roof pavilion and its floor.

Already present and unchanged: four distinct 9-storey façades, the monument
at the [mapped Unknown Soldier site](https://www.openstreetmap.org/node/3006044550)
and its public benches, the market canopy, and 13/14 matched metal litter-basket
records in the audited window. The unmatched basket (13206407108) meets the
current carriageway exclusion and was not moved. No terrace furniture or
advertising was added. Dated Street View October 2024 (panorama
EQ2vCQ-2xsOJ2yx6U4lO-w, recorded in the earlier corridor review) is not evidence
that business signage persists today; new imagery was not extracted or
visually verified on this pass. The [municipal construction update](https://tirana.al/artikull/drejt-perfundimit-parkimi-nentokesor-te-sheshi-avni-rustemi-208-vende-te-reja-parkimi-ne-zemer-te-tiranes)
describes Avni Rustemi's parking work as **in progress**, targeting mid-December
2026. The active southern approach, entrances, and new plaza surfaces remain
unmodified. Retain existing ODbL OpenStreetMap attribution.

Tests: `node --test test/tiranaOldTownPublicRealm.test.mjs`.
