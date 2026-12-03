#!/bin/bash
# Regenerate everything: schematic, board (place, route, pours), checks, fab outputs.
# Needs KiCad 10 and, for routing, a Java 25 runtime + freerouting.jar in $SL2_TOOLS
# (default: the scratchpad tools folder used when the board was first generated).
set -e
cd "$(dirname "$0")/.."
KPY="/c/Program Files/KiCad/10.0/bin/python.exe"
K="/c/Program Files/KiCad/10.0/bin/kicad-cli.exe"
python scripts/gen_pro.py
python scripts/gen_sch.py
"$K" sch erc --severity-all -o erc.rpt service-lights-v2.kicad_sch
"$K" sch export netlist --format kicadsexpr -o scripts/_net.net service-lights-v2.kicad_sch
"$KPY" scripts/gen_pcb.py place
"$KPY" scripts/gen_pcb.py route
"$KPY" scripts/gen_pcb.py finish
"$K" pcb drc --schematic-parity --severity-all -o drc.rpt service-lights-v2.kicad_pcb
bash scripts/fab.sh
