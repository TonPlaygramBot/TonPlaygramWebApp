"""Verify paired local Chromium screenshots, produced by the actual streamed
shell's WebGL fixture. No source photographs are redistributed."""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

p = Path(sys.argv[1])
r = json.loads((p / "webgl-qa.json").read_text())
summary = {}
for mode in ("normal", "career"):
    a, b = r["baseline-" + mode], r["candidate-" + mode]
    assert not a["errors"] and not b["errors"] and not a["network"] and not b["network"]
    for x, y in zip(a["runs"], b["runs"], strict=True):
        assert (x["view"], x["afterDark"]) == (y["view"], y["afterDark"])
        assert x["calls"] == y["calls"] and y["triangles"] - x["triangles"] == 6
        assert x["glError"] == y["glError"] == 0
        a0 = np.asarray(Image.open(p / x["image"]).convert("RGB")).astype(int)
        a1 = np.asarray(Image.open(p / y["image"]).convert("RGB")).astype(int)
        delta = np.abs(a0 - a1)
        mask, strong = delta.max(2) > 0, delta.max(2) > 8
        rgb = a1[strong]
        blue = (rgb[:, 2] > rgb[:, 0] + 35) & (rgb[:, 1] > rgb[:, 0] + 20)
        info = {
            "calls": [x["calls"], y["calls"]],
            "tris": [x["triangles"], y["triangles"]],
            "changed_px": int(mask.sum()),
            "strong_change_px": int(strong.sum()),
            "mean_abs_rgb": float(delta.mean()),
            "blue_strong_px": int(blue.sum()),
        }
        if blue.any():
            info["median_blue_rgb"] = np.median(rgb[blue], axis=0).tolist()
        if x["afterDark"]:
            occupied_a = (a0[:, :, 0] > 120) & (a0[:, :, 1] > 90) & (a0[:, :, 0] > a0[:, :, 2] + 20)
            occupied_b = (a1[:, :, 0] > 120) & (a1[:, :, 1] > 90) & (a1[:, :, 0] > a1[:, :, 2] + 20)
            # Actual illuminated pixel overlap, not proof of surveyed rooms.
            iou = (occupied_a & occupied_b).sum() / (occupied_a | occupied_b).sum()
            assert iou > .98
            info["warm_pane_mask_iou"] = float(iou)
            info["warm_pane_pixels"] = [int(occupied_a.sum()), int(occupied_b.sum())]
        if x["view"] == "back":
            assert not mask.any(), "Unreviewed opposite view must remain pixel-identical"
        elif not x["afterDark"]:
            assert blue.sum() > 10000, "Reviewed faces must actually render blue"
        summary[f"{mode}-{x['view']}-{'night' if x['afterDark'] else 'day'}"] = info
(p / "webgl-pixel-qa.json").write_text(json.dumps(summary, indent=2))
print(json.dumps(summary, indent=2))
# Own actual renderer screenshots only, no source photos, no synthetic edits
# to the appearance. A comparison sheet, not a live game screenshot.
W, H, pad = 600, 420, 12
out = Image.new("RGB", (3 * W + 4 * pad, 2 * H + 100), (22, 27, 33))
d = ImageDraw.Draw(out)
font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 23)
small = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 16)
d.text((pad, 10), "KAIMI · Render real WebGL i shtresës së fasadës (draft)", font=font, fill="white")
for i, view in enumerate(("long", "end", "close")):
    for j, v in enumerate(("baseline", "candidate")):
        im = Image.open(p / f"{v}-career-{view}-day.png").resize((W, H))
        x, y = pad + i * (W + pad), 42 + j * (H + 20)
        out.paste(im, (x, y))
        d.text((x, y + H + 1), ("Para" if j == 0 else "Pas") + f" · {view}", font=small, fill="white")
out.save(p / "kaimi-blue-facade-comparison.jpg", quality=91)
