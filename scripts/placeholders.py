#!/usr/bin/env python3
"""Regenerate src/placeholders.json: tiny blurred previews shown while images load.

Run after adding or replacing portfolio or store photos:
    python3 scripts/placeholders.py
Requires Pillow with WebP support (pip install pillow).
"""
import base64
import io
import json
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / 'public'
SOURCES = ['media/work/*.jpg', 'media/store/*.jpg']
EDGE = 16

out = {}
for pattern in SOURCES:
    for path in sorted(PUBLIC.glob(pattern)):
        image = ImageOps.exif_transpose(Image.open(path)).convert('RGB')
        image.thumbnail((EDGE, EDGE), Image.LANCZOS)
        buffer = io.BytesIO()
        image.save(buffer, 'WEBP', quality=40, method=6)
        out['/' + path.relative_to(PUBLIC).as_posix()] = 'data:image/webp;base64,' + base64.b64encode(buffer.getvalue()).decode()

target = ROOT / 'src' / 'placeholders.json'
target.write_text(json.dumps(out, indent=1) + '\n')
print(f'{len(out)} placeholders, {target.stat().st_size} bytes -> {target.relative_to(ROOT)}')
