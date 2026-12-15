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

## Four additional footprints checked against street photographs

These entries use the same dated OSM extract, projection and 3.2 m visual
storey spacing. Their seven point records are stored separately under
`PHOTO_CHECKED_OCCUPANCY`. On these four outlines, a street photograph
provides an independent check on the presence of upper levels. The street
views are by **IrdiIs**, supplied via Panoramax under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
Only observations and links are retained. The views date from February
2026 and cannot establish later alterations.

The count is deliberately conservative. A local floor label can count
the ground floor differently from OSM. Where the camera cuts off the roof
or the adjoining wings have different heights, the model represents only
the lower count supported by the two sources. Neither the level of the
highest shop nor the number of windows establishes an exact roof elevation.

| Retained OSM outline | Evidence | Modelled minimum |
| --- | --- | ---: |
| [Start Pizza and Stela, v3](https://www.openstreetmap.org/way/713119300/history/3) | Two shop records specify [G](https://www.openstreetmap.org/node/14006607477/history/1) and [G](https://www.openstreetmap.org/node/14006607478/history/1) with level 0. [Start Pizza](https://www.openstreetmap.org/node/14006607475/history/1) and [Stela](https://www.openstreetmap.org/node/14006607479/history/1) specify floor 1 on that same outline. The [15 February approach](https://panoramax.xyz/#pic=5894498a-9cfb-45de-b171-44d09fde678b) shows the low balcony frontage between taller buildings. The two tiers come from the address records. | 2 storeys, 6.4 m |
| [Rruga Sami Frashëri, v6](https://www.openstreetmap.org/way/56015578/history/6) | [Office node](https://www.openstreetmap.org/node/3889414303/history/5) with level 4. The [27 February approach](https://panoramax.xyz/#pic=8f30141f-224e-4bba-81cd-dff5ba9aebfd) and [nearer view](https://panoramax.xyz/#pic=9f0ad765-6518-4542-9854-e3d0c0ad319b) show two upper window rows above the office entrance by the vertical green fins. The roof is cropped. | 3 storeys, 9.6 m |
| [Rruga Kastriotët, v3](https://www.openstreetmap.org/way/1211063208/history/3) | [Indoor node at level 2](https://www.openstreetmap.org/node/11945328078/history/1). [22 February northwest view](https://panoramax.xyz/#pic=a28dcd6d-7791-492c-ae8c-2a6f9c0a9ddf) and [reverse approach](https://panoramax.xyz/#pic=f7a1fdba-e22d-4638-a12b-7e03bdc0a7da) show multiple rows on a curved glazed corner and different wings. Their precise height changes are unresolved. The taller glazed section does not determine the height of the whole footprint. | 3 storeys, 9.6 m |
| [Frederik Shiroka by Muhamet Gjollesha, v2](https://www.openstreetmap.org/way/1241934700/history/2) | [Office node at level 4](https://www.openstreetmap.org/node/11784787868/history/1). The [24 February long view](https://panoramax.xyz/#pic=6c53c16e-7662-4bf6-b7e5-b56f81cfe555) shows three window rows over the street frontage at the brick end on the left. [Further along](https://panoramax.xyz/#pic=209c58e7-ddd4-4ea8-bcde-616be0eaf759), trees obscure part of the frontage. | 4 storeys, 12.8 m |

Parking entrance markers designated as multi-storey do not establish the
above-ground floor count of an adjoining building. The Selvia corner also
remains pending because the upper-level point could not be associated
confidently with one of several attached facades in the available views.
