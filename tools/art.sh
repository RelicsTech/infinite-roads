#!/bin/bash
# Captures the map-select and loading artwork from the running game. Needs the dev server and SP=<scratch dir>.
cd "$(dirname "$0")/.."; mkdir -p public/art $SP/art
one(){ W=1920 H=1080 P=${P:-high} timeout 280 node tools/shot.mjs $SP/art/$1.png "$2" 2>&1 | grep -v boot; python3 -c "
from PIL import Image; import sys
i=Image.open('$SP/art/$1.png').convert('RGB'); i.save('public/art/$1.webp',quality=84,method=6)"; }
[ $# -gt 0 ] && { one "$1" "$2"; exit; }
