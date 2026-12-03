# Service Lights v2: carrier board

A proper PCB to replace the 2019 "temporary" veroboard in the services cabinet
(see [`docs/service-lights`](../../docs/service-lights/README.md)). An Olimex ESP32-PoE-ISO
plugs straight into it, and the three existing relay-board ribbons plug into keyed box headers.
No jumper wires, so the Nov 2026 loose-SCL failure can't happen again.

![Top render](docs/render-top.png)

| | |
|---|---|
| Size | 108 x 120 mm, 2 layers, 1.6 mm, 4x M3 holes |
| Parts | 130 placed (16 BOM lines), all SMD on the top side, 7 through-hole connectors |
| Channels | 48 (3 banks x 16), each with an amber "commanded on" LED labelled with its room |
| Checks | ERC 0, DRC 0 errors/warnings, 0 unconnected, 0 schematic-parity issues |
| Firmware | [`esphome/service_lights_v2.yaml`](../../esphome/service_lights_v2.yaml) (validated with ESPHome 2026.11) |

## How it works

```mermaid
flowchart LR
    POE["PoE switch"] --> ESP["Olimex ESP32-PoE-ISO<br/>(plugs into J1/J2)"]
    ESP -- "I2C SDA IO13 / SCL IO16<br/>4k7 pull-ups, 3V3" --> U1["U1 MCP23017 0x20"] & U2["U2 MCP23017 0x21"] & U3["U3 MCP23017 0x22"]
    ESP -- "IO32 MCP_RST (10k pull-up)" --> U1 & U2 & U3
    U1 --> D0["U4/U5 ULN2803A"] --> J3["J3 ribbon -> relay board 0"]
    U2 --> D1["U6/U7 ULN2803A"] --> J4["J4 ribbon -> relay board 1"]
    U3 --> D2["U8/U9 ULN2803A"] --> J5["J5 ribbon -> relay board 2"]
    ESP -- "IO33 1-Wire" --> T["J6 DS18B20 cabinet temp"]
    ESP -- I2C --> Q["J7 Qwiic / STEMMA QT"]
```

- **Everything runs at 3.3 V.** The old rig probably pulled I2C up to 5 V into the ESP32's 3.3 V pins.
  Here the MCP23017s run from the Olimex's 3.3 V rail, so nothing on the ESP side ever sees 5 V.
- **ULN2803A drivers.** The relay boards are "low level trigger" with optocoupler inputs: an input is
  pulled to GND to switch its relay on. A 3.3 V MCP pin can't reliably turn a 5 V opto LED *off*, so each
  channel goes through a Darlington sink. The ULN pulls the relay-board IN line to GND when the MCP
  pin is HIGH.
  - **This inverts the logic compared with 2019**: v2 firmware uses `inverted: false`.
- **Fail-safe.** At power-up the MCP23017 pins are inputs, the ULN inputs float, and the ULN's internal
  base resistors hold every output off, so **every relay is off**.
  - The same happens if the ESP resets, the 3V3 rail drops, or a ribbon comes out.
  - GPIO32 can reset all three expanders: firmware pulses it at boot, and HA has a "Recover I2C Expanders" button.
- **LEDs.**
  - **Amber (D1–D48), one per channel:** lit when the channel is commanded on (about 1 mA each, 48 mA max).
  - **Green "RLY 5V" (D50–D52), one per bank:** lit when that relay board's 5 V is present on the ribbon.
  - **Green "PWR" (D49):** the 3V3 rail.
- **ULN COM pins** are deliberately unconnected. The loads are opto LEDs, not coils, so no clamp is needed.
- **Olimex EXT1 pin 1 (+5V)** is not connected. The Olimex is powered by PoE and nothing back-feeds it.
- **Extras:**
  - **J6:** JST-XH 3-pin for a DS18B20 probe (1 GND, 2 DQ, 3 3V3). Shows in HA as "Cabinet Temperature".
  - **J7:** Qwiic socket for any I2C sensor.
  - **J8:** spare GPIO header (3V3, GND, IO4, IO14, I36, I39).
  - **TP1–TP5:** test pads for 3V3, GND, SDA, SCL and RST.

## ⚠️ Provisional: check these two things before ordering

Both live in one table at the top of [`scripts/design.py`](scripts/design.py). Change it and run
`scripts/build.sh` to regenerate everything.

### 1. Relay-board header pinout

The relay boards are the generic blue "16 Relay Module Low Level Trigger" (SRD-05VDC-SL-C relays,
LM2576, 12 V in). The usual silkscreen on their 2x10 input header is:

```
row A:  5V  2  4  6  8 10 12 14 16 GND
row B:  5V  1  3  5  7  9 11 13 15 GND
```

That's power at both ends, with odd inputs on one row and even on the other. Source: Jamtronic's
16-channel relay module quick-start guide
(https://jamtronic.com/wp-content/uploads/2022/11/16-channel.pdf). The AZ-Delivery datasheet confirms
the GND / VCC / IN1–IN16 signal set but its pinout figure is an image.

**Assumed (medium confidence):** IDC pin 1 = 5V end of the odd row, so pins 1–2 = 5V, pin 3 = IN1,
pin 4 = IN2 … pin 18 = IN16, and pins 19–20 = GND. Which end is pin 1 is the part that isn't confirmed.

**How to verify (2 minutes):** take a photo of the relay board header silkscreen with the ribbon
unplugged, or measure on the relay-board header with a meter (12 V on):
- The pin next to the ▲/square pad (pin 1) and its neighbour (pin 2) should read **+5 V** to the far-end
  pins 19–20.
- If it's the other way round (pin 1–2 = GND), change `RELAY_HEADER` so that 1/2 = GND and 19/20 = VCC,
  and reverse the IN numbers.

**If you get it wrong anyway:** with only one ribbon plugged in, a reversed pinout doesn't short
anything. The bank's green RLY 5V LED simply stays off. **So always connect one bank first and check
its green LED before plugging the others.**

### 2. Channel mapping (MCP pin to relay)

Assumed: MCP GPA0–GPA7 drive IN1–IN8 and GPB0–GPB7 drive IN9–IN16 (ESPHome pin 0–15 → relay 1–16).
The 2019 veroboard wiring isn't documented.

**Test it with the current firmware:** in HA, switch on the unused channels **Bank 2 pins 0, 7, 9
and 15** one at a time and note which relay LED lights on relay board 2. The expected answer is
relays 1, 8, 10 and 16.
- **If it differs:** keep the board and change the `number:` lines in
  `esphome/service_lights_v2.yaml`, so no re-spin is needed. Or edit `CHANNEL_TO_IN` and rebuild.
- The silkscreen room names follow the MCP pin numbers, as HA does.

## Files

| Path | What |
|---|---|
| `service-lights-v2.kicad_pro/.kicad_sch/.kicad_pcb` | The KiCad 10 project. Open it and edit normally; footprints are linked to symbols, so *Update PCB from Schematic* works |
| `scripts/design.py` | **Single source of truth:** every part, pin→net, placement, the provisional pinout and room names |
| `scripts/gen_sch.py`, `gen_pcb.py`, `gen_pro.py`, `bom.py`, `fab.sh`, `build.sh` | Generators. `bash scripts/build.sh` rebuilds schematic, board (Freerouting autoroute), checks and fab outputs |
| `fab/service-lights-v2-gerbers.zip` | Gerbers (RS-274X, X2) + Excellon drills (PTH/NPTH) + drill maps |
| `fab/service-lights-v2-bom.csv` | BOM with manufacturer + MPN for every placed part |
| `fab/service-lights-v2-pos.csv` | Pick-and-place (mm, top side; includes THT for reference) |
| `docs/` | Schematic PDF, top-copper PDF, 3D renders (top, bottom, isometric) |
| `erc.rpt`, `drc.rpt` | Latest check reports |

After a manual edit in KiCad, run ERC/DRC there and re-export fab files with `bash scripts/fab.sh`.
Don't re-run `build.sh` after hand edits: it regenerates the board from `design.py` and overwrites them.

## Ordering at CircuitHub

- **Upload:** CircuitHub accepts KiCad projects directly. Otherwise use the gerber zip + BOM + pos CSV.
- **Board:** 2 layers, FR-4, 1.6 mm, 1 oz copper. Lead-free HASL or ENIG (ENIG is nicer for the
  fine-pitch parts). Black solder mask with white silkscreen suits the HOUSE//OS look; green is fine.
- **Rules:**
  - 0.3 mm signal tracks, 0.5 mm 3V3/GND, 0.2 mm minimum clearance
  - Vias 0.7/0.35 mm (0.8/0.4 on 3V3/GND)
  - Smallest hole 0.35 mm
  - All standard.
- **Assembly:**
  - All SMD parts are on the top side: 3x SOIC-28W, 6x SOIC-18W, 0603/0805 passives and LEDs, 1x JST-SH.
  - THT: J1/J2 1x10 sockets, J3–J5 2x10 box headers, J6 JST-XH, J8 1x6 header.
  - Fiducials FID1–3 are provided.
  - **LED polarity:** pad 1 = cathode (KiCad standard).
  - **Box header key:** must match the footprint's notch so the existing ribbons go in the normal way.
- **Quantity:** 3 (one to fit, one spare, one to experiment on). Ask them to fit the sockets
  **without** an Olimex. That's yours to supply.
- **Bring:**
  - This README.
  - A relay board ribbon, to check the box-header fit and orientation with them.
  - Ideally the photo or meter reading from step 1 above.

### Parts not on the board BOM

- **A new Olimex ESP32-PoE-ISO** with its EXT1/EXT2 headers soldered **pointing down**, the way
  Olimex places them. The 2019 unit has them pointing up, and it stays as the untouched fallback.
- **DS18B20 waterproof probe** and a JST-XH 3-pin housing: 1 GND (black), 2 DQ (yellow/white),
  3 3V3 (red). Optional.
- **4x M3 standoffs** for the backplate. Two optional M2 holes (H5/H6) match the Olimex Rev O
  mounting holes if you want to screw the module down.

## Migration plan

1. **Before ordering:** do the two checks above.
2. **Bench bring-up**, before going near the cabinet:
   - **Power:** plug the new Olimex into the board, without ribbons, and power it from any PoE port.
     The green **PWR** LED should light.
   - **Flash:** flash `esphome/service_lights_v2.yaml` over USB:
     `esphome run service_lights_v2.yaml --device COMx` (the first flash has to be USB).
   - **Check in the ESPHome log:** I2C scan finds 0x20, 0x21 and 0x22, and "I2C Expander Problem" is off.
   - **Check in HA:** toggle a few switches and watch the amber LED next to that room's name light up.
     "Cabinet Temperature" reads if a probe is fitted.
   - The new Olimex has a different MAC. Keep the old one unplugged while it's on the network, because
     both are called `service_lights`.
3. **Swap-over** at the cabinet, about 15 minutes:
   - **Unplug:** the old Olimex's PoE cable, then the three ribbons from the veroboard. Lights on
     those circuits go off.
   - **Mount** the v2 board, then plug in the PoE cable.
   - **Ribbons:** plug in **one** ribbon, J3 for bank 0, and check its green **RLY 5V** LED. Then plug
     in J4 and J5.
   - **In HA:** Settings → Devices → ESPHome. Delete the old *Service Lights* entry, then add the new
     device when it's discovered.
     - Because every switch name is unchanged, HA recreates the same entity IDs
       (`switch.light_bank_N_pin_NN`), so the dashboards and HOUSE//OS keep working.
4. **Walk test:**
   - Open HOUSE//OS on your phone, toggle each light and check the right room lights.
   - Fix any mismatch with `number:` in the YAML.
5. **Fallback:** the veroboard and the 2019 Olimex are untouched. To go back:
   - Plug the ribbons and PoE back into the veroboard.
   - Re-add the old device in HA.
   - The old firmware is still on that Olimex.

## Bring-up checklist

- [ ] Visual check: chip orientation (pin-1 dots), LED polarity, no solder bridges on the SOICs
- [ ] Meter: 3V3 to GND not shorted (TP1/TP2)
- [ ] Olimex fitted, PoE on: PWR LED on, 3.3 V at TP1
- [ ] v2 firmware flashed. Log shows MCP23017 at 0x20/0x21/0x22; "I2C Expander Problem" off
- [ ] All 48 switches toggle their amber LED
- [ ] "Recover I2C Expanders" button: LEDs blink off, then states are restored
- [ ] Relay-board ribbon pin 1–2 = +5 V checked with a meter
- [ ] One ribbon in: green RLY 5V LED on. Then the other two
- [ ] Walk test with HOUSE//OS, YAML `number:` fixed if needed
- [ ] Old veroboard + Olimex labelled and stored as the fallback
