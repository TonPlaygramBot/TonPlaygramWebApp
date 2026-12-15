# Compact roof sites around Tirana

Review date 2026-12-15. The two Tirana maps and Racing now use these exterior shells for rendering and collisions. The nearest named street helps locate the review area. It does not establish an address or identify the occupants.

## Evidence

The horizontal outlines come from [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints), [Albania tile 120233322](https://minedbuildings.z5.web.core.windows.net/global-buildings/2026-02-03/global-buildings.geojsonl/RegionName=Albania/quadkey=120233322/part-00196-4feead82-d499-422b-94cb-c036c212127a.c000.csv.gz), dataset index dated 2026-02-23, under [CDLA Permissive 2.0](https://cdla.dev/permissive-2-0/). SHA-256 of the compressed download is `d7d38893f3552bf29161af676a6caddedc61fdbbe61948ef385651710806ab36`. Row numbers start at zero. Coordinates use the shared 41.3275° N, 19.8188° E origin and centimetre rounding. The closing vertex is implicit. Game IDs equal 7000000000000 plus the source row.

After screening 33,879 compact outlines for conflicts, the review compared 22 shortlisted sites with [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer). Twelve outlines match visible roof forms. Ten remain excluded because of unclear outlines, adjoining structures or absent roofs. For example, row 71604 near Shahin Toçi appeared to be open ground. The imagery capture dates are unknown. These checks support a roof at each retained location but cannot verify present conditions, facade details or exact heights. No images were traced or included.

| Source row | Nearby street | Outline m² | Esri zoom / row / column | Visual height m |
|---:|---|---:|---|---:|
| 174864 | Rruga Sadik Hoxha | 131 | 18/97974/145525 | 6.4 |
| 91659 | Rruga Kartilat | 111 | 18/97938/145514 | 9.6 |
| 216173 | Rruga Kartilat | 102 | 18/97939/145514 | 6.4 |
| 115711 | Rruga Selim Jegeni | 161 | 18/97990/145522 | 9.6 |
| 134561 | Rruga Ali Mema | 133 | 18/97982/145530 | 9.6 |
| 33841 | Rruga Fuat Toptani | 181 | 18/97976/145524 | 6.4 |
| 138055 | Rruga Selim Jegeni | 163 | 18/97991/145521 | 9.6 |
| 143559 | Rruga Damian Himarioti | 118 | 18/97979/145472 | 9.6 |
| 229006 | Rruga Fadil Hadushaj | 140 | 18/97979/145471 | 6.4 |
| 192397 | Rruga Bruzi | 120 | 18/97954/145485 | 9.6 |
| 132270 | Rruga Ali Mema | 114 | 18/97982/145530 | 9.6 |
| 204358 | Rruga Sali Nivica | 134 | 18/97969/145518 | 6.4 |

## Eastern review from Njësia 2

The reference point is [Njësia Administrative Nr. 2](https://tirana.al/njesia-administrative/njesia-nr-2/info), Rruga Petro Nini Luarasi, former Shtëpia e Rinisë. The [mapped node](https://www.openstreetmap.org/node/10950616148) lies inside [way 1227869701](https://www.openstreetmap.org/way/1227869701). The existing municipal model stays in place. Distances below are straight-line distances from its mapped point (955.63, 183.59) to each outline’s mean vertex position. The search extends east and southeast beyond the immediate neighbourhood.

The second pass, also on 2026-12-15, uses the same source tile and checks the map with the first twelve contours already in place. Eight more small sites have corresponding roof forms in Esri World Imagery. Image dates remain unknown. Four of the new sites use the lowest neighbourhood estimate of 3.2 m. These are unverified visual proxies. Their actual heights and storey counts remain open.

| Source row | Nearby street | Outline m² | Esri zoom / row / column | Visual height m | Distance m |
|---:|---|---:|---|---:|---:|
| 97549 | Rruga Petro Nini Luarasi | 102 | 19/195937/291026 | 6.4 | 178 |
| 24462 | Rruga Sali Nivica | 105 | 19/195939/291032 | 3.2 | 487 |
| 186735 | Rruga Sali Nivica | 159 | 19/195938/291037 | 6.4 | 778 |
| 146222 | Rruga Idriz Dollaku | 173 | 19/195939/291039 | 9.6 | 919 |
| 171287 | Rruga Fuat Toptani | 172 | 19/195955/291041 | 3.2 | 1386 |
| 217407 | Rruga Haki Gjici | 123 | 19/195952/291043 | 3.2 | 1363 |
| 116914 | Rruga Irfan Tërshana | 136 | 19/195955/291046 | 3.2 | 1596 |
| 141578 | Rruga Fuat Toptani | 123 | 19/195953/291049 | 6.4 | 1710 |

A separate local check against [Geofabrik Albania](https://download.geofabrik.de/europe/albania.html) from 2026-12-12 found conflicts at candidate 232823 with apartment way 1576299930 and service way 1576299932, and at 22079 with apartment way 1590845134 and its paths. Those sites remain excluded. The closest candidate at 56 m (47830) also remains excluded because its roof is difficult to separate from its neighbours. The accepted contours preserve mapped road, path, tree, yard, gate and boundary clearances.

## Scale and safeguards

Heights are visual estimates based on the median of the five closest nearby low-rise buildings with explicit storey counts in the source map (© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0). The comparison uses unnamed whole buildings up to 12.81 m tagged `house`, `detached`, `villa`, `residential` or `yes`, within 110 m by polygon separation. The game uses 3.2 m per reference level. The generic `building=yes` classification enables default window bays and only indicates that the contour is a building. No level, use, roof type or construction date is assigned to the new sites.

Run `node --test test/tiranaReviewedApartmentWays.test.mjs`. The checks cover uniqueness across all three worlds, visual height provenance, separation from existing shells, road and path buffers, urban circuits, water, mapped open areas, tree trunks, walls and yard panels. The additions use the existing streamed neighbourhood layer and share its materials.
