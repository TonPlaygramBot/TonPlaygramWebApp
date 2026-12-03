# Tirana residential gate ways: additional evidence pass

This review covers OSM gates represented as ways, a distinct source shape
from gate nodes screened in #26320. It never writes WORLD data, installs a
decoration, assumes ownership, or turns an access point into a collision.

```
python3 webapp/scripts/audit-tirana-gate-ways.py
python3 -m unittest discover -s test -p 'tiranaGateWayAudit.test.py'
```

The audit checks the pinned ODbL part and archive checksums before reading.
It requires two distinct terminal flanks, a straight mapped span in the
asset's supported size range, and excludes permit-only access and mapped
non-residential contexts. A pass only enters manual review, never the game.
A later placement still needs a dated, matching public view, ordinary
residential frontage, a confirmed safe side, and the existing game's
clearance checks for both worlds. Source: © OpenStreetMap contributors,
2026-09-12 urban archive, ODbL 1.0.

A scan of all 580,579 elements (80,429 ways) yielded three gate ways.
Two touched mapped boundaries at both ends. One was restricted access;
one was a closed area rather than an opening; the remaining linear
candidate joined the interior of a wall rather than a matching terminal
flank. The focused Google Street View check for that remaining candidate
returned “No Street View imagery available here.” No photo was copied,
no fallback pose guessed, and no sites entered placement. The classifier
was run against the source records for all three, including incident
mapped ways, and passed five automated regression tests.
