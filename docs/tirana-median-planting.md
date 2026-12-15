# 21 Dhjetori and the western end of Myslym Shyri

The shared ground layer now renders the low clipped hedge along four observed parts of Rruga Muhamet Gjollesha. The stretches lie on either side of Rruga e Kavajës and the junction with Myslym Shyri. No hedge is inferred along the undivided length of Myslym Shyri.

## Visual references

Panoramax, IrdiIs, CC BY-SA 4.0. These are visual references only. No panoramas, image crops or textures from them ship in the games. The links document conditions at capture, with approximate start and end limits in the Tirana metre frame.

| Local z in metres | Observation and date | Reference frames |
| --- | --- | --- |
| 110–156 | North of the 21 Dhjetori junction, 24 February 2026 | [Approach](https://panoramax.xyz/#pic=a2ef0b22-5ec4-4327-9793-764295a72e1c), [hedge](https://panoramax.xyz/#pic=f734d601-eaf1-462c-851c-79927e01bf9d), [queue](https://panoramax.xyz/#pic=9857f21a-3dfc-4a66-a85a-211c96e8b0f7) |
| 218–300 | Break after the junction, clipped shrubs leading to the pedestrian crossing, 13 February 2026 | [Rail](https://panoramax.xyz/#pic=9595605a-11a0-4791-91b3-c9dd2b062c17), [near end](https://panoramax.xyz/#pic=e3a5a756-3fba-469c-8396-59db005b60d3), [middle](https://panoramax.xyz/#pic=982e9371-b5e1-4a60-9e75-2bea0bc790df), [crossing](https://panoramax.xyz/#pic=60f19e25-4b66-491c-babd-78865ffc3e54) |
| 310–426 | Narrow kerb and dense hedge north of Myslym Shyri, 13 February 2026 | [After crossing](https://panoramax.xyz/#pic=43935262-4654-480a-b96c-47c7bd7a4f68), [profile](https://panoramax.xyz/#pic=56e94824-5542-4a5e-9bfc-ce33a2dca1ae), [end](https://panoramax.xyz/#pic=a5794d84-1dd8-42fe-b9ca-a97f14b8f484), [gap](https://panoramax.xyz/#pic=76eb7e94-7179-4632-b769-65a8eabe2b3f) |
| 470–496 | Looking back toward the crossing from the south, 15 February 2026 | [Crossing](https://panoramax.xyz/#pic=1bdd491e-769c-4aa4-a9fc-3bb53b10551c), [hedge](https://panoramax.xyz/#pic=0cacce7c-7ff2-4500-88c0-f1ead55c0876) |

The positions follow paired carriageways in the project's existing map (© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)). Width adapts to the visual road widths. Shrub height, foliage, kerb section and endpoint offsets are authored approximations. The renderer omits panels where the paired carriageways disappear, the gap is too narrow or the active race ribbon cuts through the strip. Roads, traffic, collisions and gameplay remain unchanged.

## Verification

Run `npm run test:navigation --prefix webapp -- MedianPlanting GroundDetailLayer`. Coverage includes real road clearances, crossing gaps, a new footpath, the Racing ribbon, near leaf detail, battery mode and disposal. One shared opaque material draws the curbed hedge in one instance batch and the close leaves in one additional batch. Battery mode skips leaves. The normal CityRelief pass moves every vertex with the underlying road.

For a close isolated review, set a 900 × 540 perspective camera at (-1226, 1.38, 356), vertical FOV 51°, looking toward (-1227.8, 0.38, 362.2), toggling only the median group. The isolated road and building context uses plain materials to expose gaps and intersections.
