#!/bin/bash
# Re-embed the four sky spreads into tests/nest-preview.html after re-rendering.
cd "$(dirname "$0")/.." && python3 - <<'PY'
import base64, re, io
from PIL import Image
def dataurl(path):
    im = Image.open(path).convert('RGB')
    buf = io.BytesIO()
    im.save(buf, 'JPEG', quality=82)
    return 'data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode()
p = 'tests/nest-preview.html'
s = open(p).read()
for mood in ('dawn', 'day', 'dusk', 'night'):
    s = re.sub(rf"  {mood}: 'data:image/jpeg;base64,[^']*'", f"  {mood}: '{dataurl(f'tests/nest-sky-{mood}.png')}'", s)
open(p, 'w').write(s)
print('re-embedded')
PY
