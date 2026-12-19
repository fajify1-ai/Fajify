"""Generate the Business Android and iOS launcher icons from the approved artwork."""

import json
from pathlib import Path

from PIL import Image

root = Path(__file__).resolve().parents[1]
with Image.open(root / 'scripts/business_launcher_source.webp') as source:
    image = source.convert('RGB')


def write_icon(path, size):
    image.resize((size, size), Image.Resampling.LANCZOS).save(path, optimize=True)


android = root / 'android/app/src/main/res'
for density, size in [('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)]:
    write_icon(android / f'mipmap-{density}/ic_launcher.png', size)

ios = root / 'ios/Runner/Assets.xcassets/AppIcon.appiconset'
for entry in json.loads((ios / 'Contents.json').read_text())['images']:
    size = round(float(entry['size'].split('x')[0]) * float(entry['scale'][:-1]))
    write_icon(ios / entry['filename'], size)
