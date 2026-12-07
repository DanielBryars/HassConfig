# BRIDGE: ship's-bridge console

A Lovelace card (`custom:bridge-card`) that runs the house like a ship's bridge. It is built on the
[OpenBridge](https://www.openbridge.no) design system, the open maritime UI guideline from the Ocean Industries Concept Lab.
It is deployed as the **Bridge** dashboard (`/dashboard-bridge`, icon `mdi:ferry`), and the existing dashboards are untouched.

![Lighting, night palette](lighting.jpg)
![Engine room, day palette](engine.jpg)

*(Screenshots are from demo mode.)*

## Pages

The ☰ button in the top bar switches between four pages.

| Page | What's on it |
|---|---|
| **Lighting** | Floor-plan mimic of both decks, traced from the GA plans (`../house-os/house.json`, shared with HOUSE//OS). Tap a room to switch its circuit. Lit rooms and fixtures are highlighted. The lower deck draws the 14 stair LEDs on the curved stair. Next to it are all 22 circuits as switches with bank/pin, plus the shed lights and stair LEDs. *Upper deck off*, *Lower deck off* and *All off* need two presses: the first press arms the button for 4 s. |
| **Conning** | Compass with the wind barb (met.no forecast; Beaufort, knots, direction), weather readouts, sun elevation and azimuth, a utility-room CO₂ gauge with caution and warning bands, room temperatures, and the front-door lock. |
| **Engine room** | Grid import gauge, solar PV gauge (against the 3.68 kW inverter limit), Octopus rate now and next with the off-peak flag, load bars per circuit, hot water and heating switches, MVHR, EV charger, and a 24 h grid and solar trend from HA history. |
| **Alerts** | Alarms, warnings and cautions worked out live from HA states (see below), with ACK per alert and *Acknowledge all*. Acks are kept in the browser (localStorage), per device. The bell in the top bar shows the count and the highest severity. It blinks while an alarm or warning is unacknowledged. |

**Palettes.** The ☀ button opens the OpenBridge brilliance menu, which has four palettes: day, dusk, night and bright.
It also has a brightness slider. *Follow the sun* (on by default) picks the palette from `sun.sun` elevation: day
above 6°, dusk down to −6°, night below. Each device remembers its own choice.

## Alert rules

| Severity | When |
|---|---|
| Alarm | Any `switch.light_bank_*` unavailable (Service Lights ESP32 / I²C down), or the front-door lock jammed |
| Warning | Lock Z-Wave node dead; lock battery empty; CO₂ > 1500 ppm; grid voltage outside 216–253 V; consumer unit 2 or MVHR overpowering |
| Caution | Lock battery low; CO₂ > 1000 ppm; utility humidity > 75 %; a watched device offline (bathroom/kitchen sensors, living-room air monitor, intruder alarm, workshop manifold, kitchen NSPanel, shed bench-left light) |

To change rules or entities, edit the `E`, `TEMPS`, `LOADS`, `WATCH` and `OVERPOWER` tables and `_alerts()` at the top of `www/bridge/bridge.js`.

## Files

| Path | What |
|---|---|
| `www/bridge/bridge.js` | The card (plain ES module, no build step) |
| `www/bridge/vendor/openbridge.js` | The OpenBridge components the card uses, bundled and minified (1.1 MB rather than the 12 MB full bundle) |
| `www/bridge/vendor/obc-theme.js` | OpenBridge palette tokens, re-scoped from `:root` to the card's `:host` so HA's own pages keep their theme |
| `www/bridge/vendor/NotoSans.ttf` | OpenBridge's typeface (OFL) |
| `www/bridge/dev.html` | Standalone harness: `dev.html#demo` (simulated) or `#token=<HA access token>` (live). Add `&page=engine&palette=night&open=popAlerts`. Not deployed |
| `tools/bridge-vendor/` | Rebuilds `vendor/`: `npm i && node build.mjs` |

**Licence.** The vendored code is OpenBridge web components **1.0.1** (April 2026), the last release published under
Apache-2.0 alone. Releases from 2.0 onwards are AGPL-3.0-only for their first 180 days, and only then also become
Apache-2.0. So don't bump the version in `tools/bridge-vendor` without checking the licence on the release.
See `www/bridge/vendor/LICENSE-*.txt`.

## Install / update

1. Copy `www/bridge/` (without `dev.html`) to `/config/www/bridge/`. The card also reads `/config/www/house-os/house.json`.
2. Settings → Dashboards → ⋮ → **Resources** → `/local/bridge/bridge.js?v=1` as a *JavaScript module*.
3. Add a dashboard with one **Panel** view and the card `type: custom:bridge-card`. The optional `page:` sets the start
   page (`lighting`, `conning`, `engine`, `alerts`) and `title:` sets the app title (default `Applebrook`).

`/local` is cached for 31 days, so bump `?v=` after every deploy. `bridge.js` passes it on to `house.json`.
