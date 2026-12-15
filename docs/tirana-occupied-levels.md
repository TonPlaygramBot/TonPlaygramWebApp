# Minimum visible storeys from mapped indoor levels

The shared Tirana model used its 3.2 m unknown-height placeholder for five
buildings with occupied upper levels. Each correction is a **lower bound**
using the existing 3.2 m per storey convention. A point inside a building can
establish an occupied floor, while the roofline, mezzanines, setbacks and the
full number of floors remain unverified. The model applies one height to the
retained footprint.

## Evidence

[OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL
1.0, [Geofabrik Albania](https://download.geofabrik.de/europe/albania.html)
extract dated 2026-12-12T21:21:21Z. The [OSM level convention](https://wiki.openstreetmap.org/wiki/Key:level)
uses 0 for the ground floor. The uppermost positive level plus one gives
the minimum rendered count. The two negative levels within Concord Center
contribute no above-ground height.

| OSM footprint | Examples of indoor evidence | Storeys represented | Approximate height |
| --- | --- | ---: | ---: |
| [Pajtoni Center, v9](https://www.openstreetmap.org/way/474922329/history/9) | [Big Market at 0](https://www.openstreetmap.org/node/10566611275/history/3), [Vitalux at 1](https://www.openstreetmap.org/node/11608509934/history/1), [Pajtoni at 2](https://www.openstreetmap.org/node/11608509937/history/1), [Ginger at 3](https://www.openstreetmap.org/node/11608509936/history/1) | 4 | 12.8 m |
| [Casa Italia, v1](https://www.openstreetmap.org/way/1248895609/history/1) | [Conad at 0](https://www.openstreetmap.org/node/11608452757/history/1) and [GoTech at 1](https://www.openstreetmap.org/node/11608452758/history/1) | 2 | 6.4 m |
| [Concord Center, Rruga 5 Maji, v6](https://www.openstreetmap.org/way/456810062/history/6) | [Courier](https://www.openstreetmap.org/node/11544310508/history/1) and [facilities](https://www.openstreetmap.org/node/11544310509/history/1) both at 1 | 2 | 6.4 m |
| [Rruga Ali Demi, v1](https://www.openstreetmap.org/way/726001462/history/1) | [Fed Invest at 0](https://www.openstreetmap.org/node/11564998779/history/1) and [Mobileri Juart at 1](https://www.openstreetmap.org/node/6806741527/history/3) | 2 | 6.4 m |
| [Apartment building north of the centre, v9](https://www.openstreetmap.org/way/383063109/history/9) | [Hair salon](https://www.openstreetmap.org/node/4538555894/history/7) and [fitness centre](https://www.openstreetmap.org/node/11735193871/history/1) both at 1 | 2 | 6.4 m |

## Review and limits

The retained and December way coordinates agreed in order to the centimetre.
Each retained outline is a single shell without a courtyard. The review
excluded solitary point records, nonintegral floor labels, address numbers
and a bare level on a building outline. A lone level 8 point on Rruga Xhemal
Tafaj was left pending a clear second source. No change to its height was made.

The source module records all 20 interior points with OSM ID, revision,
floor and projected coordinates. Tests verify that each point falls in exactly
one active footprint. The building keeps its original tags and unknown-height
classification. A changed outline, vertical evidence, building use or previous
height override prevents reapplication. Recheck the point evidence when
refreshing the extract. The overlay neither creates floor-by-floor interiors
nor moves storefronts.
