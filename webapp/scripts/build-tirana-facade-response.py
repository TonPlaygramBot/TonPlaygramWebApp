"""Pack CC0 OpenGL tangent X/Y and roughness from existing Poly Haven scans."""
from pathlib import Path
from hashlib import sha256
import json
from PIL import Image

ROOT = Path(__file__).resolve().parents[1] / 'public/assets/tirana-streets'
OUT = ROOT / 'environment'
families = (('materials/plastered_wall_02', 'plastered_wall_02'),
            ('environment/rough_concrete', 'rough_concrete'))
items = []
atlas = Image.new('RGB', (512, 256))
for idx, (prefix, name) in enumerate(families):
    paths = [ROOT / f'{prefix}-{suffix}.jpg' for suffix in ('nor_gl', 'rough')]
    normal = Image.open(paths[0]).convert('RGB').resize((240, 240), Image.Resampling.LANCZOS)
    rough = Image.open(paths[1]).convert('L').resize((240, 240), Image.Resampling.LANCZOS)
    packed = Image.merge('RGB', (*normal.split()[:2], rough))
    # Duplicate the trim into the padding (the shader mirrors the sample).
    tile = Image.new('RGB', (256, 256))
    tile.paste(packed, (8, 8))
    tile.paste(packed.crop((0, 0, 1, 240)).resize((8, 240)), (0, 8))
    tile.paste(packed.crop((239, 0, 240, 240)).resize((8, 240)), (248, 8))
    tile.paste(tile.crop((0, 8, 256, 9)).resize((256, 8)), (0, 0))
    tile.paste(tile.crop((0, 247, 256, 248)).resize((256, 8)), (0, 248))
    atlas.paste(tile, (idx * 256, 0))
    items.append(dict(slot=idx, source=f'https://polyhaven.com/a/{name}', license='CC0-1.0',
                      inputs={str(f.relative_to(ROOT)):sha256(f.read_bytes()).hexdigest() for f in paths}))
asset = OUT / 'civilian-facade-response-v1.webp'
atlas.save(asset, format='WEBP', lossless=True, method=6, exact=True)
manifest = dict(file=asset.name, width=512, height=256, channels='OpenGL normal X, normal Y, roughness',
                attribution=items, license='CC0-1.0', sha256=sha256(asset.read_bytes()).hexdigest(), bytes=asset.stat().st_size)
(OUT / 'civilian-facade-response-source.json').write_text(json.dumps(manifest, indent=2)+'\n')
