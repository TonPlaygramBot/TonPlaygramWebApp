# Tirana 27 road and sidewalk overlap spot audit

Baseline web release: fb26118. Visual surfaces only; WORLD, path navigation,
collision, elevations, deck footprint, lane widths and railings stay unchanged.

* Sampled 64 at-grade road segments across Durrësit, Kavajës, Dibrës, Bardhyl,
  Elbasanit and Myslym Shyri. Their 665 road-mask-clipped paving polygons had
  zero footprint overlap with their own final asphalt strip. The 20 mm curb
  bevel and meeting of different surface elevations are intentional. This
  sample does not cover all geometry owners or the entire street network.
* Scanned 416 non-tunnel bridge records: 11 walk/drive intersections over
  0.30 m², six explicitly same-grade mapped sidewalks. A candidate is not
  automatically a defect; separate levels and crossings can overlap by design.
* At reviewed parallel Nazmi Rushiti way 1244237890:0, the former walking
  ribbon overlapped the final asphalt polygon of way 725394223:0 by 29.51 m².
  Both render owners clip the inward sidewalk top to clear the asphalt.
  The pedestrian-side outer edge stays fixed, retaining over 1.40 m of
  visual pavement. Only Tirana 27 opts in.
* The follow-up includes Rruga e Shkodrës, Rruga e Elbasanit and five
  spans of way 1349098675. These seven account for an additional 9.73 m²
  of same-grade overlap. Across the eight reviewed spans, the two render
  paths now clip against the actual carriageway edges with a 4 mm margin.
  The mesh test checks the 16 resulting Float32 surfaces against asphalt.
  The rule is limited to known pairs and skips mismatched layers, missing
  spans, crossings and strips too narrow to retain 1.2 m of pavement.
