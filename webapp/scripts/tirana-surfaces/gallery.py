"""Package the original WebGL JPEGs and timings for offline review."""
from base64 import b64encode
import json
from pathlib import Path
from statistics import median
import sys

root = Path(sys.argv[1])
views = [
    ('dhjetori', '21 Dhjetori', 'Asfalti i thatë, skaji i karrexhatës dhe kurorat e pemëve.'),
    ('kavaja', 'Rruga e Kavajës', 'Gjethet dhe trungu përpara vitrinës në të njëjtën dritë.'),
    ('frontage', 'Kavaja nga afër', 'Struktura e suvasë dhe kontakti mes ndërtesës dhe trotuarit.'),
    ('blloku', 'Blloku', 'Suvaja, tullat e ekspozuara dhe hijet te parvazet e ndërtesës.'),
    ('astir', 'Astir', 'Hija e godinave mbi rrugë. Kamera është 1,37 m mbi tokë.'),
    ('night', 'Blloku natën', 'E njëjta fasadë si gjatë ditës. Krahaso ndriçimin brenda dhe jashtë.'),
    ('racing', 'Racing', 'Bulevardi Dëshmorët e Kombit pranë Lanës. Kamera e shoferit në provën e brendshme të xhiros së lirë.'),
]
records = []
for key, title, note in views:
    data, photos = [], []
    for folder in ['baseline', 'candidate']:
        path = root / folder / key
        data.append(json.loads(path.with_suffix('.json').read_text()))
        photos.append('data:image/jpeg;base64,' + b64encode(path.with_suffix('.jpg').read_bytes()).decode())
    for field in ('name', 'position', 'clock', 'sky', 'direction', 'fov'):
        if data[0].get(field) != data[1].get(field):
            raise ValueError((key, field, data[0].get(field), data[1].get(field)))
    if any(d['error'] for d in data):
        raise ValueError(key)
    stats = [round(median(d['frame'])) for d in data]
    print(key, stats, data[0]['position'], [d['render']['calls'] for d in data])
    records.append(dict(key=key, title=title, note=note, photos=photos, stats=stats, clock=data[0]['clock']))

template = Path(__file__).with_name('gallery.html').read_text()
destination = Path(sys.argv[2]) if len(sys.argv) > 2 else root / 'Tirana.html'
destination.write_text(template.replace('/*CAPTURES*/[]', json.dumps(records)))
