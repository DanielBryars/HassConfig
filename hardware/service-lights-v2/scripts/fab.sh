#!/bin/bash
# Fabrication + documentation outputs into fab/ and docs/.
set -e
cd "$(dirname "$0")/.."
K="/c/Program Files/KiCad/10.0/bin/kicad-cli.exe"
P=service-lights-v2.kicad_pcb
rm -rf fab && mkdir -p fab/gerbers docs
"$K" pcb export gerbers --layers F.Cu,B.Cu,F.Paste,B.Paste,F.Silkscreen,B.Silkscreen,F.Mask,B.Mask,Edge.Cuts \
    --subtract-soldermask --no-protel-ext -o fab/gerbers/ "$P" >/dev/null
"$K" pcb export drill --format excellon --excellon-separate-th --generate-map --map-format pdf \
    -o fab/gerbers/ "$P" >/dev/null
"$K" pcb export pos --format csv --units mm --side both -o fab/service-lights-v2-pos.csv "$P" >/dev/null
"$K" sch export pdf -o docs/service-lights-v2-schematic.pdf service-lights-v2.kicad_sch >/dev/null
"$K" pcb export pdf --layers F.Cu,F.Silkscreen,Edge.Cuts --mode-single -o docs/service-lights-v2-top.pdf "$P" >/dev/null || true
python scripts/bom.py
python - <<'EOF'
import zipfile, pathlib
g = pathlib.Path("fab/gerbers")
with zipfile.ZipFile("fab/service-lights-v2-gerbers.zip", "w", zipfile.ZIP_DEFLATED) as z:
    for f in sorted(g.iterdir()):
        z.write(f, f.name)
print("zip:", len(list(g.iterdir())), "files")
EOF
# 3D renders (stock KiCad 3D models; the Olimex itself is not modelled)
"$K" pcb render --side top --quality high --width 2400 --height 2600 --background opaque -o docs/render-top.png "$P" >/dev/null
"$K" pcb render --side bottom --quality high --width 2400 --height 2600 --background opaque -o docs/render-bottom.png "$P" >/dev/null
"$K" pcb render --side top --quality high --width 2400 --height 1600 --background opaque --perspective \
    --rotate "-40,0,25" --zoom 0.75 -o docs/render-iso.png "$P" >/dev/null
echo "fab outputs done"
