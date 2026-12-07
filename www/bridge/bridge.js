// BRIDGE: a ship's-bridge style console for Apple Brook House, built on the OpenBridge design system
// (https://www.openbridge.no, web components 1.0.1, Apache-2.0). Lovelace card: `type: custom:bridge-card`.
// Plain ES module, no build step for this file; the OpenBridge subset in vendor/ is built by tools/bridge-vendor.
import './vendor/openbridge.js';
import { themeCss, docCss } from './vendor/obc-theme.js';

const BASE = new URL('.', import.meta.url).href;
// HA serves /local with a 31-day cache, so data fetches carry the card's ?v= too.
const BUST = new URL(import.meta.url).search;

// ---------------------------------------------------------------- entities
export const E = {
  weather: 'weather.forecast_home', sun: 'sun.sun',
  grid: 'sensor.national_grid_supply_power', gridV: 'sensor.national_grid_supply_voltage',
  gridA: 'sensor.national_grid_supply_current', gridPf: 'sensor.national_grid_supply_power_factor',
  gridCost: 'sensor.octopus_energy_electricity_21j0090178_2000057044256_previous_accumulative_cost', gridCo2: 'sensor.electricity_maps_co2_intensity',
  solar: 'sensor.sn_97572_pv_power', solarDay: 'sensor.sn_97572_daily_yield', solarStatus: 'sensor.sn_97572_status',
  rate: 'sensor.octopus_energy_electricity_21j0090178_2000057044256_current_rate',
  nextRate: 'sensor.octopus_energy_electricity_21j0090178_2000057044256_next_rate',
  offPeak: 'binary_sensor.octopus_energy_electricity_21j0090178_2000057044256_off_peak',
  hotWater: 'switch.hot_water', heating: 'switch.heating_demand',
  mvhrSw: 'switch.shellyem_ec64c9c4a7b5', mvhr: 'sensor.shellyem_ec64c9c4a7b5_channel_1_power',
  evStatus: 'sensor.openevse_openevse_4ca8_charging_status', ev: 'sensor.openevse_openevse_4ca8_current_power',
  evConn: 'binary_sensor.house_front_openevse_openevse_4ca8_vehicle_connected',
  evSession: 'sensor.openevse_openevse_4ca8_usage_this_session', evAmps: 'sensor.openevse_openevse_4ca8_charging_current',
  co2: 'sensor.air_quality_utility_room_carbon_dioxide_2', hum: 'sensor.air_quality_utility_room_humidity_2',
  voc: 'sensor.air_quality_utility_room_voc_index_2', pm25: 'sensor.air_quality_utility_room_pm2_5_2',
  lock: 'lock.conexis_l1', door: 'binary_sensor.conexis_l1_current_status_of_the_door',
  lockNode: 'sensor.node_5_node_status', lockJam: 'binary_sensor.conexis_l1_lock_jammed',
  lockBatt: 'binary_sensor.conexis_l1_charge_battery_soon', lockBattNow: 'binary_sensor.conexis_l1_charge_battery_now',
};
const TEMPS = [
  ['Entrance', 'sensor.tasmota_analog_temperature1'],
  ['Downstairs hall', 'sensor.tasbathroom_analog_temperature1'],
  ['Utility', 'sensor.air_quality_utility_room_temperature_2'],
  ['Main bathroom', 'sensor.main_bathroom_temp_temperature'],
  ['Kitchen', 'sensor.kitchen_temp_temperature'],
  ['Living room', 'sensor.airquality_living_room_temperature'],
];
const LOADS = [
  ['Consumer unit 1', 'sensor.consumer_unit_one_supply_power', 6000],
  ['MVHR', 'sensor.shellyem_ec64c9c4a7b5_channel_1_power', 400],
  ['EV charger', 'sensor.openevse_openevse_4ca8_current_power', 7400],
  ['Ovens', 'sensor.shellyproem50_08f9e0e8af78_em1_power', 4000],
  ['Pumps', 'sensor.shellyproem50_08f9e0e8af78_em0_power', 1000],
  ['Carport', 'sensor.carport_power', 2000],
  ['Shed', 'sensor.shed_supply_power', 4000],
];
// Devices whose absence is worth a caution. [title, entity, unavailable-means]
const WATCH = [
  ['Main bathroom sensor', 'sensor.main_bathroom_temp_temperature'],
  ['Kitchen sensor', 'sensor.kitchen_temp_temperature'],
  ['Living room air monitor', 'sensor.airquality_living_room_carbon_dioxide'],
  ['Intruder alarm', 'alarm_control_panel.chadlington_alarm'],
  ['Workshop manifold', 'switch.ws_manifold_0_pin_00'],
  ['Kitchen NSPanel', 'switch.nspanelkit'],
  ['Shed bench left light', 'light.bench_left'],
];
const OVERPOWER = [
  ['Consumer unit 2 overpowering', 'binary_sensor.consumer_unit_2_overpowering'],
  ['MVHR supply overpowering', 'binary_sensor.shellyem_ec64c9c4a7b5_overpowering'],
];

export { TEMPS, LOADS, WATCH, OVERPOWER };

const PAGES = [
  { id: 'lighting', label: 'Lighting', icon: 'obi-light-bulb-on' },
  { id: 'conning', label: 'Conning', icon: 'obi-ship' },
  { id: 'engine', label: 'Engine room', icon: 'obi-engine' },
  { id: 'alerts', label: 'Alerts', icon: 'obi-alerts' },
];
const DECKS = { g: 'Upper deck', l: 'Lower deck' };

// ---------------------------------------------------------------- helpers
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const bad = (s) => !s || s.state === 'unavailable' || s.state === 'unknown';
const store = {
  get(k, d) { try { const v = localStorage.getItem('bridge.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('bridge.' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
};
const pinOf = (entity) => { const m = /bank_(\d)_pin_(\d\d)/.exec(entity); return m ? `BANK ${m[1]} · PIN ${m[2]}` : ''; };
const hhmm = (d) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const dayStr = (d) => d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
const SEV = { alarm: 3, warning: 2, caution: 1 };

if (!document.getElementById('bridge-doc-css')) {
  // @property / @keyframes only register at document level; the font must be declared there too.
  const s = document.createElement('style'); s.id = 'bridge-doc-css';
  s.textContent = docCss + `@font-face{font-family:"Noto Sans";src:url("${BASE}vendor/NotoSans.ttf") format("truetype");font-weight:100 900;font-display:swap}`;
  document.head.append(s);
}

const CSS = `
:host{display:block;position:relative;height:var(--bridge-height,calc(100vh - var(--header-height,56px)));min-height:480px;
  background:var(--container-backdrop-color);color:var(--element-active-color);font-family:"Noto Sans",sans-serif;overflow:hidden;
  -webkit-font-smoothing:antialiased}
*{box-sizing:border-box}
.shell{display:flex;flex-direction:column;height:100%}
obc-top-bar{flex:none;position:relative;z-index:5}
.body{position:relative;flex:1;min-height:0}
main{position:absolute;inset:0;overflow-y:auto;overflow-x:hidden;padding:12px}
.nav{position:absolute;left:0;top:0;bottom:0;z-index:4;width:min(320px,100%)}
.nav obc-navigation-menu{height:100%}
.pop{position:absolute;top:4px;right:8px;z-index:4;box-shadow:0 4px 24px rgba(0,0,0,.35);border-radius:8px;
  background:var(--container-section-color)}
.pop.alerts{width:min(640px,calc(100% - 16px));overflow:hidden}
.pop.alerts obc-alert-menu{display:block;width:100%}
.pop .extra{padding:8px 12px 12px;border-top:1px solid var(--border-divider-color)}
.scrim{position:absolute;inset:0;z-index:3}
.hidden{display:none!important}

.grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));align-items:start;min-width:0}
.lighting{grid-template-columns:minmax(0,1.5fr) minmax(300px,1fr)}
.col{display:flex;flex-direction:column;gap:12px;min-width:0}
@media (max-width:900px){.lighting{grid-template-columns:minmax(0,1fr)}}
.panel{background:var(--container-background-color);border:1px solid var(--border-outline-color);border-radius:8px;
  padding:12px 14px;min-width:0}
.panel.wide{grid-column:1/-1}
.ph{display:flex;align-items:center;gap:12px;margin:-2px 0 10px;min-height:32px;flex-wrap:wrap}
.ph h2{margin:0;font-size:13px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--element-neutral-color);flex:1}
.ph .sub{font-size:12px;color:var(--element-inactive-color)}
h3{margin:14px 0 4px;font-size:12px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--element-neutral-color);
  display:flex;justify-content:space-between}
h3 .n{color:var(--element-inactive-color);font-weight:400}

/* mimic */
.decks{display:grid;gap:12px;grid-template-columns:1fr 1fr}
.decks.one{grid-template-columns:1fr}
@media (max-width:700px){.decks{grid-template-columns:1fr}}
figure{margin:0;min-width:0}
figcaption{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--element-inactive-color);margin-bottom:4px}
svg.plan{width:100%;height:auto;display:block}
.plan .wall{fill:var(--element-inactive-color)}
.plan .line{fill:none;stroke:var(--element-disabled-color);stroke-width:.04}
.plan .room{fill:var(--container-section-color);stroke:var(--border-outline-color);stroke-width:.04;transition:fill .25s}
.plan .room.has{cursor:pointer}
.plan .room.has:hover{fill:var(--element-disabled-color)}
.plan .room.on{fill:var(--instrument-enhanced-tertiary-color)}
.plan .fx{fill:var(--container-background-color);stroke:var(--element-inactive-color);stroke-width:.06;pointer-events:none}
.plan .fx.on{fill:var(--instrument-enhanced-primary-color);stroke:var(--instrument-enhanced-primary-color)}
.plan .fx.halo{fill:var(--instrument-enhanced-primary-color);stroke:none;opacity:0;transition:opacity .25s}
.plan .fx.halo.on{opacity:.22}
.plan text{font-size:.42px;fill:var(--element-neutral-color);text-anchor:middle;pointer-events:none;letter-spacing:.02em}
.plan text.on{fill:var(--element-active-enhanced-color)}
.plan .step{stroke:var(--element-disabled-color);stroke-width:.09;cursor:pointer}
.plan .step.on{stroke:var(--instrument-enhanced-primary-color)}

/* circuits */
.summary{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:6px}
.summary .lit{font-size:28px;font-weight:600;color:var(--element-active-enhanced-color);font-variant-numeric:tabular-nums}
.summary .lit small{font-size:14px;color:var(--element-inactive-color);font-weight:400}
.actions{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 4px}
.actions obc-button{flex:1 1 auto}
obc-toggle-switch{display:block}
.cols{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr));column-gap:16px}
.steps{display:grid;grid-template-columns:repeat(14,1fr);gap:4px;margin-top:6px}
.steps button{height:28px;border-radius:4px;border:1px solid var(--normal-enabled-border-color);background:var(--normal-enabled-background-color);
  color:var(--element-inactive-color);font:inherit;font-size:10px;cursor:pointer;padding:0}
.steps button.on{background:var(--instrument-enhanced-tertiary-color);border-color:var(--instrument-enhanced-primary-color);color:var(--element-active-enhanced-color)}
.armed{--normal-enabled-background-color:var(--warning-enabled-background-color);--raised-enabled-background-color:var(--warning-enabled-background-color);
  --on-normal-active-color:#fff;--on-raised-active-color:#fff}

/* instruments */
.inst{display:flex;justify-content:center;align-items:center}
.inst.compass{height:300px}
.inst.compass obc-compass{width:300px;height:300px}
.inst.radial{height:210px}
.inst.radial obc-gauge-radial{width:210px;height:210px}
.readouts{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:8px;margin-top:8px}
.ro{border:1px solid var(--border-outline-color);border-radius:6px;padding:6px 10px;min-width:0}
.ro .k{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--element-inactive-color);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ro .v{font-size:22px;font-weight:600;font-variant-numeric:tabular-nums;color:var(--element-active-color);white-space:nowrap}
.ro .v.enh{color:var(--element-active-enhanced-color)}
.ro .v small{font-size:12px;font-weight:400;color:var(--element-neutral-color);margin-left:3px}
.ro .v.off{color:var(--element-disabled-color)}
.row{display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid var(--border-divider-color);min-height:40px}
.row:last-child{border-bottom:0}
.row .k{flex:1;min-width:0;color:var(--element-neutral-color)}
.row .v{font-variant-numeric:tabular-nums;font-weight:600}
.row .v small{font-weight:400;color:var(--element-neutral-color);margin-left:2px}
.bar{display:grid;grid-template-columns:120px 1fr 72px;align-items:center;gap:10px;padding:5px 0}
.bar .k{font-size:13px;color:var(--element-neutral-color);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bar .t{height:14px;border:1px solid var(--instrument-frame-tertiary-color);border-radius:3px;position:relative;overflow:hidden;
  background:var(--instrument-frame-primary-color)}
.bar .t i{position:absolute;left:0;top:0;bottom:0;background:var(--instrument-regular-secondary-color);transition:width .4s}
.bar .t i.hi{background:var(--instrument-enhanced-secondary-color)}
.bar .v{text-align:right;font-variant-numeric:tabular-nums;font-weight:600}
.vg{display:flex;gap:14px;align-items:stretch}
.vg .g{width:116px;height:240px;flex:none}
.vg .side{flex:1;min-width:0}
.trend{height:220px}
.trend svg{width:100%;height:100%;display:block}
.trend .ax{stroke:var(--border-outline-color);stroke-width:1}
.trend .gl{stroke:var(--border-divider-color);stroke-width:1;stroke-dasharray:2 4}
.trend text{fill:var(--element-inactive-color);font-size:11px}
.trend .s1{fill:none;stroke:var(--instrument-regular-primary-color);stroke-width:1.6}
.trend .s1f{fill:var(--instrument-regular-tertiary-color);opacity:.6}
.trend .s2{fill:none;stroke:var(--instrument-enhanced-primary-color);stroke-width:1.6}
.legend{display:flex;gap:16px;font-size:12px;color:var(--element-neutral-color);margin-top:4px}
.legend i{display:inline-block;width:14px;height:3px;vertical-align:middle;margin-right:6px}
.tags{display:flex;gap:6px;flex-wrap:wrap}
.note{font-size:12px;color:var(--element-inactive-color);margin-top:8px;line-height:1.4}

/* alerts page */
.alist{display:flex;flex-direction:column;gap:6px}
.alist obc-alert-menu-item{display:block}
.empty{padding:40px 0;text-align:center;color:var(--element-inactive-color)}
.empty b{display:block;font-size:18px;color:var(--element-neutral-color);margin-bottom:6px}
`;

// ---------------------------------------------------------------- card
class BridgeCard extends HTMLElement {
  setConfig(config) {
    this._config = { page: 'lighting', title: 'Applebrook', ...(config || {}) };
    this._page = store.get('page', this._config.page);
    if (!PAGES.some((p) => p.id === this._page)) this._page = 'lighting';
  }
  getCardSize() { return 12; }
  getGridOptions() { return { columns: 'full', rows: 'auto' }; }

  set hass(h) {
    this._hass = h;
    if (!this._root) this._init();
    else if (this.D) this._update();
  }
  get hass() { return this._hass; }

  connectedCallback() {
    this._tick = setInterval(() => this._clock(), 1000);
    this._clock();
  }
  disconnectedCallback() { clearInterval(this._tick); clearTimeout(this._armT); }

  // ------------------------------------------------ setup
  async _init() {
    this._root = this.attachShadow({ mode: 'open' });
    const view = store.get('view', { follow: true, palette: 'day', brightness: 50 });
    this._view = view;
    this._acks = new Set(store.get('acks', []));
    this._root.innerHTML = `<style>${themeCss}${CSS}</style>
      <div class="shell">
        <obc-top-bar id="top" apptitle="${esc(this._config.title)}" pagename="" showclock showdimmingbutton
          dimmingbuttonbreakpointpx="0">
          <obc-alert-button slot="alerts" id="alertBtn" counter flatmaxbreakpointpx="0"></obc-alert-button>
          <obc-clock slot="clock" id="clock"></obc-clock>
        </obc-top-bar>
        <div class="body">
          <main id="main"></main>
          <div class="scrim hidden" id="scrim"></div>
          <div class="nav hidden" id="nav">
            <obc-navigation-menu>
              ${PAGES.map((p) => `<obc-navigation-item slot="main" label="${p.label}" data-page="${p.id}" hasicon>
                <${p.icon} slot="icon"></${p.icon}></obc-navigation-item>`).join('')}
              <obc-navigation-item slot="footer" label="Classic dashboard" data-href="/lovelace/0" hasicon>
                <obi-dashboard slot="icon"></obi-dashboard></obc-navigation-item>
            </obc-navigation-menu>
          </div>
          <div class="pop hidden" id="popBri">
            <obc-brilliance-menu id="bri"></obc-brilliance-menu>
            <div class="extra"><obc-toggle-switch id="follow" label="Follow the sun" hasicon externalcontrol>
              <obi-clear-day slot="icon"></obi-clear-day></obc-toggle-switch></div>
          </div>
          <div class="pop alerts hidden" id="popAlerts"><obc-alert-menu id="alertMenu" canackall></obc-alert-menu></div>
        </div>
      </div>`;
    const $ = (id) => this._root.getElementById(id);
    this.$ = $;
    const top = $('top');
    top.addEventListener('menu-button-clicked', () => this._toggle('nav'));
    top.addEventListener('dimming-button-clicked', () => this._toggle('popBri'));
    $('alertBtn').addEventListener('click-alert', () => this._toggle('popAlerts'));
    $('alertBtn').addEventListener('click', () => this._toggle('popAlerts'));
    $('scrim').addEventListener('click', () => this._toggle(null));
    $('nav').addEventListener('click', (e) => {
      const it = e.target.closest('obc-navigation-item'); if (!it) return;
      if (it.dataset.href) { this._navigate(it.dataset.href); return; }
      this._go(it.dataset.page);
    });
    const bri = $('bri');
    bri.addEventListener('palette-changed', (e) => { this._view.palette = e.detail.value; this._view.follow = false; this._applyView(); });
    bri.addEventListener('brightness-changed', (e) => { this._view.brightness = e.detail.value; this._applyView(); });
    $('follow').addEventListener('input', (e) => { this._view.follow = e.detail.checked; this._applyView(); });
    const menu = $('alertMenu');
    menu.addEventListener('ack-all-visible-click', () => this._ackAll());
    menu.addEventListener('go-to-alert-list-click', () => { this._toggle(null); this._go('alerts'); });
    menu.addEventListener('alert-list-click', () => { this._toggle(null); this._go('alerts'); });

    try {
      this.D = await (await fetch(BASE + '../house-os/house.json' + BUST, { cache: 'no-cache' })).json();
    } catch (e) {
      $('main').innerHTML = `<div class="empty"><b>No house data</b>Could not load ../house-os/house.json (${esc(e.message)}).</div>`;
      return;
    }
    this._applyView();
    this._go(this._page);
  }

  _navigate(path) {
    history.pushState(null, '', path);
    window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } }));
  }

  _toggle(which) {
    const was = which && !this.$(which).classList.contains('hidden');
    for (const id of ['nav', 'popBri', 'popAlerts']) this.$(id).classList.add('hidden');
    const show = which && !was;
    if (show) this.$(which).classList.remove('hidden');
    this.$('scrim').classList.toggle('hidden', !show);
    const top = this.$('top');
    top.menuButtonActivated = show && which === 'nav';
    top.dimmingButtonActivated = show && which === 'popBri';
  }

  _go(page) {
    this._page = page; store.set('page', page);
    this._toggle(null);
    const p = PAGES.find((x) => x.id === page);
    this.$('top').pageName = p.label;
    for (const it of this._root.querySelectorAll('obc-navigation-item[data-page]')) it.checked = it.dataset.page === page;
    this._binds = [];
    const main = this.$('main');
    main.scrollTop = 0;
    main.innerHTML = this['_page_' + page]();
    this['_wire_' + page]?.(main);
    this._update();
  }

  // ------------------------------------------------ view (palette / brightness)
  _autoPalette() {
    const el = this._hass?.states[E.sun]?.attributes?.elevation;
    if (el == null) return 'day';
    return el > 6 ? 'day' : el > -6 ? 'dusk' : 'night';
  }
  _applyView() {
    const v = this._view;
    const pal = v.follow ? this._autoPalette() : v.palette;
    if (this.dataset.obcTheme !== pal) this.dataset.obcTheme = pal;
    const b = Math.max(10, Math.min(100, v.brightness ?? 50));
    const f = b <= 50 ? 0.35 + 0.65 * (b / 50) : 1 + 0.3 * ((b - 50) / 50);
    this.$('main').style.filter = Math.abs(f - 1) < 0.01 ? '' : `brightness(${f.toFixed(2)})`;
    const bri = this.$('bri'); bri.palette = pal; bri.brightness = b;
    const fol = this.$('follow'); fol.checked = !!v.follow;
    store.set('view', v);
  }

  _clock() {
    const c = this._root?.getElementById('clock'); if (!c) return;
    c.timeZoneOffsetHours = -new Date().getTimezoneOffset() / 60;
    c.date = new Date().toISOString();
  }

  // ------------------------------------------------ state helpers
  s(id) { return this._hass?.states[id]; }
  n(id) { const s = this.s(id); const v = s ? parseFloat(s.state) : NaN; return Number.isFinite(v) ? v : NaN; }
  on(id) { return this.s(id)?.state === 'on'; }
  call(domain, service, data) { return this._hass.callService(domain, service, data); }
  toggle(entity) {
    const domain = entity.split('.')[0];
    return this.call(domain === 'light' ? 'light' : domain === 'switch' ? 'switch' : 'homeassistant', 'toggle', { entity_id: entity });
  }
  bind(fn) { this._binds.push(fn); }

  _update() {
    if (!this.D || !this._binds) return;
    if (this._view?.follow) this._applyView();
    for (const fn of this._binds) { try { fn(); } catch (e) { console.warn('bridge bind', e); } }
    this._updateAlerts();
  }

  // ------------------------------------------------ readout markup
  ro(id, key, unit = '', cls = '') {
    return `<div class="ro"><div class="k">${esc(key)}</div><div class="v ${cls}" id="${id}">–<small>${esc(unit)}</small></div></div>`;
  }
  setRo(id, val, unit = '', digits = 0, off = false) {
    const el = this._root.getElementById(id); if (!el) return;
    const txt = typeof val === 'number' ? (Number.isFinite(val) ? val.toFixed(digits) : '–') : (val ?? '–');
    el.innerHTML = `${esc(txt)}${unit ? `<small>${esc(unit)}</small>` : ''}`;
    el.classList.toggle('off', off || txt === '–');
  }

  // ================================================================ LIGHTING
  _lights() { return this.D.lights; }
  _page_lighting() {
    const D = this.D;
    const byFloor = (f) => D.lights.filter((l) => l.floor === f);
    const sw = (l) => `<obc-toggle-switch data-entity="${l.entity}" label="${esc(l.name)}" description="${pinOf(l.entity)}"
        hasdescription externalcontrol hasbottomdivider></obc-toggle-switch>`;
    const group = (title, items, key) => `<h3>${title}<span class="n" id="n-${key}"></span></h3><div class="cols">${items}</div>`;
    const deckSel = store.get('deck', 'both');
    return `<div class="grid lighting"><div class="col">
      <section class="panel">
        <div class="ph"><h2>Lighting mimic</h2>
          <obc-toggle-button-group id="deckSel" value="${deckSel}">
            <obc-toggle-button-option value="g">Upper</obc-toggle-button-option>
            <obc-toggle-button-option value="both">Both</obc-toggle-button-option>
            <obc-toggle-button-option value="l">Lower</obc-toggle-button-option>
          </obc-toggle-button-group></div>
        <div class="decks" id="decks">${['g', 'l'].map((f) => `<figure data-floor="${f}">
          <figcaption>${DECKS[f]} · ${esc(D.floors[f].name)}</figcaption>${this._plan(f)}</figure>`).join('')}</div>
        <div class="note">Tap a room to switch its circuit. Lit rooms are highlighted. The lower deck shows the stair LEDs step by step.</div>
      </section>
      <section class="panel">
        <div class="ph"><h2>Shed &amp; stairs</h2></div>
        ${group('Shed', D.shed.map((l) => `<obc-toggle-switch data-entity="${l.entity}" label="${esc(l.name)}" description="${l.entity}"
            hasdescription externalcontrol hasbottomdivider></obc-toggle-switch>`).join(''), 'shed')}
        <h3>Stair LEDs<span class="n" id="n-stairs"></span></h3>
        <div class="steps">${[...D.stairLights].sort((a, b) => a.step - b.step).map((s) =>
          `<button data-entity="${s.entity}" title="Step ${s.step + 1}">${s.step + 1}</button>`).join('')}</div>
      </section></div>
      <section class="panel">
        <div class="ph"><h2>Circuits</h2></div>
        <div class="summary"><div class="lit" id="litN">–</div>
          <div class="tags" id="litTags"></div></div>
        <div class="actions">
          <obc-button variant="normal" data-off="g">Upper deck off</obc-button>
          <obc-button variant="normal" data-off="l">Lower deck off</obc-button>
          <obc-button variant="raised" data-off="all">All off</obc-button>
        </div>
        ${group(DECKS.g, byFloor('g').map(sw).join(''), 'g')}
        ${group(DECKS.l, byFloor('l').map(sw).join(''), 'l')}
      </section></div>`;
  }

  _plan(f) {
    const D = this.D;
    if (!this._bounds) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const fl of Object.values(D.floors)) for (const w of fl.walls) for (const [x, y] of w.o) {
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
      for (const l of D.lights) for (const [x, y] of l.fixtures || []) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      const m = 0.6; this._bounds = [x0 - m, y0 - m, x1 - x0 + 2 * m, y1 - y0 + 2 * m];
    }
    const fl = D.floors[f];
    const pts = (p) => p.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
    const ring = (p) => 'M' + p.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join('L') + 'Z';
    const lightOf = {}; for (const l of D.lights) if (l.floor === f) lightOf[l.room] = l;
    let s = `<svg class="plan" viewBox="${this._bounds.map((v) => v.toFixed(2)).join(' ')}" data-floor="${f}">`;
    for (const r of fl.rooms) {
      const l = lightOf[r.id];
      s += `<polygon class="room${l ? ' has' : ''}" points="${pts(r.poly)}"${l ? ` data-entity="${l.entity}"` : ''}><title>${esc(l ? l.name : r.id)}</title></polygon>`;
    }
    for (const ln of fl.lines || []) s += `<polyline class="line" points="${pts(ln)}"/>`;
    for (const w of fl.walls) s += `<path class="wall" fill-rule="evenodd" d="${ring(w.o)}${(w.h || []).map(ring).join('')}"/>`;
    if (f === 'l' && D.stair) {
      const S = D.stair, n = D.stairLights.length;
      for (const st of D.stairLights) {
        const a = S.a_bot + (S.a_top - S.a_bot) * ((st.step + 0.5) / n);
        const r0 = S.r - S.width / 2 + 0.12, r1 = S.r + S.width / 2 - 0.12;
        s += `<line class="step" data-entity="${st.entity}" x1="${(S.c[0] + r0 * Math.cos(a)).toFixed(2)}" y1="${(S.c[1] + r0 * Math.sin(a)).toFixed(2)}"
          x2="${(S.c[0] + r1 * Math.cos(a)).toFixed(2)}" y2="${(S.c[1] + r1 * Math.sin(a)).toFixed(2)}"/>`;
      }
    }
    for (const l of D.lights) if (l.floor === f) for (const [x, y] of l.fixtures || []) {
      s += `<circle class="fx halo" data-fx="${l.entity}" cx="${x}" cy="${y}" r="0.55"/><circle class="fx" data-fx="${l.entity}" cx="${x}" cy="${y}" r="0.16"/>`;
    }
    for (const r of fl.rooms) {
      const l = lightOf[r.id]; if (!l || !r.seed) continue;
      s += `<text data-lbl="${l.entity}" x="${r.seed[0].toFixed(2)}" y="${(r.seed[1] + 0.12).toFixed(2)}">${esc(l.name.toUpperCase())}</text>`;
    }
    return s + '</svg>';
  }

  _wire_lighting(main) {
    const D = this.D;
    const deckSel = main.querySelector('#deckSel');
    const showDeck = (v) => {
      store.set('deck', v);
      main.querySelector('#decks').classList.toggle('one', v !== 'both');
      for (const fig of main.querySelectorAll('figure[data-floor]')) fig.classList.toggle('hidden', v !== 'both' && fig.dataset.floor !== v);
    };
    deckSel.addEventListener('value', (e) => showDeck(e.detail.value));
    showDeck(store.get('deck', 'both'));
    main.addEventListener('click', (e) => {
      const t = e.target.closest('[data-entity]');
      if (t && t.tagName !== 'OBC-TOGGLE-SWITCH') this.toggle(t.dataset.entity);
    });
    for (const sw of main.querySelectorAll('obc-toggle-switch[data-entity]')) sw.addEventListener('input', () => this.toggle(sw.dataset.entity));
    for (const b of main.querySelectorAll('obc-button[data-off]')) b.addEventListener('click', () => this._offGroup(b));

    const switches = [...main.querySelectorAll('obc-toggle-switch[data-entity]')];
    const rooms = [...main.querySelectorAll('.room[data-entity], .step[data-entity], .steps button[data-entity]')];
    const fx = [...main.querySelectorAll('[data-fx]')], lbl = [...main.querySelectorAll('[data-lbl]')];
    this.bind(() => {
      for (const sw of switches) { const s = this.s(sw.dataset.entity); sw.checked = s?.state === 'on'; sw.disabled = bad(s); }
      for (const r of rooms) r.classList.toggle('on', this.on(r.dataset.entity));
      for (const c of fx) c.classList.toggle('on', this.on(c.dataset.fx));
      for (const t of lbl) t.classList.toggle('on', this.on(t.dataset.lbl));
      const count = (list) => list.filter((e) => this.on(e)).length;
      const g = D.lights.filter((l) => l.floor === 'g').map((l) => l.entity), l = D.lights.filter((x) => x.floor === 'l').map((x) => x.entity);
      const shed = D.shed.map((x) => x.entity), stairs = D.stairLights.map((x) => x.entity);
      const lit = count(g) + count(l);
      main.querySelector('#litN').innerHTML = `${lit}<small> / ${g.length + l.length} lit</small>`;
      main.querySelector('#n-g').textContent = `${count(g)} on`;
      main.querySelector('#n-l').textContent = `${count(l)} on`;
      main.querySelector('#n-shed').textContent = `${count(shed)} on`;
      main.querySelector('#n-stairs').textContent = `${count(stairs)} on`;
      const offline = [...g, ...l].some((e) => bad(this.s(e)));
      main.querySelector('#litTags').innerHTML = offline ? '<obc-tag label="RELAY CONTROLLER OFFLINE" color="red"></obc-tag>'
        : '<obc-tag label="ESP32 ONLINE" color="green"></obc-tag>';
    });
  }

  _offGroup(btn) {
    const which = btn.dataset.off;
    const D = this.D;
    const ents = which === 'all' ? [...D.lights.map((l) => l.entity), ...D.shed.map((l) => l.entity), ...D.stairLights.map((l) => l.entity)]
      : D.lights.filter((l) => l.floor === which).map((l) => l.entity);
    const lit = ents.filter((e) => this.on(e));
    if (!lit.length) return;
    // Two-press confirm, like a bridge console: the first press arms the button for 4 s.
    if (this._armed !== btn) {
      if (this._armed) this._disarm();
      this._armed = btn; btn.dataset.label = btn.textContent; btn.textContent = `Confirm: ${lit.length} off`; btn.classList.add('armed');
      this._armT = setTimeout(() => this._disarm(), 4000);
      return;
    }
    this._disarm();
    this.call('homeassistant', 'turn_off', { entity_id: lit });
  }
  _disarm() {
    clearTimeout(this._armT);
    const b = this._armed; if (!b) return;
    b.textContent = b.dataset.label; b.classList.remove('armed'); this._armed = null;
  }

  // ================================================================ CONNING
  _page_conning() {
    return `<div class="grid">
      <section class="panel">
        <div class="ph"><h2>Wind</h2><span class="sub">met.no forecast</span></div>
        <div class="inst compass"><obc-compass id="compass" heading="0" courseoverground="0" showlabels></obc-compass></div>
        <div class="readouts">${this.ro('wSpd', 'Wind', 'kn', 'enh')}${this.ro('wDir', 'From', '°')}${this.ro('wBft', 'Beaufort', '')}</div>
      </section>
      <section class="panel">
        <div class="ph"><h2>Weather</h2><span class="sub" id="wCond"></span></div>
        <div class="readouts">${this.ro('wT', 'Outside', '°C', 'enh')}${this.ro('wDew', 'Dew point', '°C')}${this.ro('wHum', 'Humidity', '%')}
          ${this.ro('wP', 'Pressure', 'hPa')}${this.ro('wCloud', 'Cloud', '%')}${this.ro('wUv', 'UV index', '')}</div>
        <h3>Sun</h3>
        <div class="readouts">${this.ro('sEl', 'Elevation', '°')}${this.ro('sAz', 'Azimuth', '°')}${this.ro('sNext', 'Next', '')}</div>
        <div class="note" id="palNote"></div>
      </section>
      <section class="panel">
        <div class="ph"><h2>Air · utility room</h2></div>
        <div class="vg"><div class="g"><obc-gauge-vertical id="co2g" minvalue="400" maxvalue="2000" primarytickmarkinterval="400" secondarytickmarkinterval="100"></obc-gauge-vertical></div>
          <div class="side"><div class="readouts" style="margin-top:0">${this.ro('aCo2', 'CO₂', 'ppm', 'enh')}${this.ro('aHum', 'Humidity', '%')}
            ${this.ro('aVoc', 'VOC index', '')}${this.ro('aPm', 'PM2.5', 'µg/m³')}</div>
            <div class="note">CO₂ caution above 1000 ppm, warning above 1500 ppm.</div></div></div>
      </section>
      <section class="panel">
        <div class="ph"><h2>Temperatures</h2></div>
        ${TEMPS.map(([k], i) => `<div class="row"><span class="k">${esc(k)}</span><span class="v" id="t${i}">–</span></div>`).join('')}
      </section>
      <section class="panel">
        <div class="ph"><h2>Front door</h2><span class="sub">Conexis L1</span></div>
        <div class="readouts" style="margin-top:0">${this.ro('dLock', 'Lock', '')}${this.ro('dDoor', 'Door', '')}${this.ro('dNode', 'Z-Wave', '')}</div>
        <div class="tags" id="dTags" style="margin-top:10px"></div>
      </section>
    </div>`;
  }
  _wire_conning(main) {
    const compass = main.querySelector('#compass'), co2g = main.querySelector('#co2g');
    co2g.advices = [{ min: 1000, max: 1500, type: 'advice', hinted: true }, { min: 1500, max: 2000, type: 'caution', hinted: true }];
    this.bind(() => {
      const w = this.s(E.weather), a = w?.attributes || {};
      const kn = a.wind_speed != null ? (a.wind_speed_unit === 'km/h' ? a.wind_speed / 1.852 : a.wind_speed_unit === 'm/s' ? a.wind_speed * 1.9438 : a.wind_speed) : NaN;
      const b = [1, 3, 6, 10, 16, 21, 27, 33, 40, 47, 55, 63].findIndex((t) => kn < t), bft = b < 0 ? 12 : b;
      // The compass draws the wind barb from a Beaufort number, not a speed.
      compass.windSpeed = Number.isFinite(kn) ? Math.max(1, bft) : null;
      compass.windFromDirection = a.wind_bearing ?? null;
      this.setRo('wSpd', kn, 'kn', 1); this.setRo('wDir', a.wind_bearing, '°', 0);
      this.setRo('wBft', Number.isFinite(kn) ? bft : '–');
      this.setRo('wT', a.temperature, '°C', 1); this.setRo('wDew', a.dew_point, '°C', 1); this.setRo('wHum', a.humidity, '%', 0);
      this.setRo('wP', a.pressure, 'hPa', 0); this.setRo('wCloud', a.cloud_coverage, '%', 0); this.setRo('wUv', a.uv_index, '', 1);
      main.querySelector('#wCond').textContent = w ? w.state.replace(/[-_]/g, ' ') : '';
      const sun = this.s(E.sun), sa = sun?.attributes || {};
      this.setRo('sEl', sa.elevation, '°', 1); this.setRo('sAz', sa.azimuth, '°', 0);
      const nextKey = sun?.state === 'above_horizon' ? 'next_setting' : 'next_rising';
      this.setRo('sNext', sa[nextKey] ? `${nextKey === 'next_setting' ? '↓' : '↑'} ${hhmm(new Date(sa[nextKey]))}` : '–');
      main.querySelector('#palNote').textContent = this._view.follow
        ? `Palette follows the sun: day above 6°, dusk to −6°, night below. Now ${this._autoPalette()}.`
        : 'Palette set by hand. Turn on "Follow the sun" in the brilliance menu to make it automatic.';
      const co2 = this.n(E.co2);
      co2g.value = Number.isFinite(co2) ? Math.min(2000, Math.max(400, co2)) : undefined;
      this.setRo('aCo2', co2, 'ppm'); this.setRo('aHum', this.n(E.hum), '%', 0);
      this.setRo('aVoc', this.n(E.voc), ''); this.setRo('aPm', this.n(E.pm25), 'µg/m³', 1);
      TEMPS.forEach(([, id], i) => {
        const v = this.n(id), el = main.querySelector('#t' + i);
        el.innerHTML = Number.isFinite(v) ? `${v.toFixed(1)}<small>°C</small>` : '<small>offline</small>';
      });
      const lock = this.s(E.lock), node = this.s(E.lockNode);
      this.setRo('dLock', lock ? lock.state.toUpperCase() : '–');
      this.setRo('dDoor', this.s(E.door) ? (this.on(E.door) ? 'OPEN' : 'CLOSED') : '–');
      this.setRo('dNode', node ? node.state.toUpperCase() : '–', '', 0, node?.state === 'dead');
      const tags = [];
      if (node?.state === 'dead') tags.push('<obc-tag label="NOT RESPONDING" color="red"></obc-tag>');
      if (this.on(E.lockBattNow)) tags.push('<obc-tag label="BATTERY EMPTY" color="red"></obc-tag>');
      else if (this.on(E.lockBatt)) tags.push('<obc-tag label="BATTERY LOW" color="yellow"></obc-tag>');
      if (this.on(E.lockJam)) tags.push('<obc-tag label="JAMMED" color="red"></obc-tag>');
      main.querySelector('#dTags').innerHTML = tags.join('');
    });
  }

  // ================================================================ ENGINE ROOM
  _page_engine() {
    return `<div class="grid">
      <section class="panel">
        <div class="ph"><h2>Grid</h2><span class="sub" id="gDir"></span></div>
        <div class="inst radial"><obc-gauge-radial id="gGauge" minvalue="0" maxvalue="10" primarytickmarkinterval="2" secondarytickmarkinterval="0.5" showlabels></obc-gauge-radial></div>
        <div class="readouts">${this.ro('gP', 'Import', 'kW', 'enh')}${this.ro('gV', 'Voltage', 'V')}${this.ro('gA', 'Current', 'A')}
          ${this.ro('gCost', 'Cost yesterday', '£')}</div>
      </section>
      <section class="panel">
        <div class="ph"><h2>Solar</h2><span class="sub" id="pvStat"></span></div>
        <div class="inst radial"><obc-gauge-radial id="pvGauge" minvalue="0" maxvalue="4" primarytickmarkinterval="1" secondarytickmarkinterval="0.25" showlabels priority="enhanced"></obc-gauge-radial></div>
        <div class="readouts">${this.ro('pvP', 'PV', 'kW', 'enh')}${this.ro('pvDay', 'Today', 'kWh')}${this.ro('pvPct', 'Of 3.68 kW', '%')}</div>
      </section>
      <section class="panel">
        <div class="ph"><h2>Tariff</h2><span class="sub">Octopus</span></div>
        <div class="readouts" style="margin-top:0">${this.ro('tNow', 'Rate now', 'p/kWh', 'enh')}${this.ro('tNext', 'Next', 'p/kWh')}
          ${this.ro('tCo2', 'Grid CO₂', 'g/kWh')}</div>
        <div class="tags" id="tTags" style="margin-top:10px"></div>
      </section>
      <section class="panel">
        <div class="ph"><h2>Loads</h2><span class="sub">W</span></div>
        ${LOADS.map(([k], i) => `<div class="bar"><span class="k">${esc(k)}</span><span class="t"><i id="lb${i}"></i></span><span class="v" id="lv${i}">–</span></div>`).join('')}
      </section>
      <section class="panel">
        <div class="ph"><h2>Boiler &amp; ventilation</h2></div>
        <obc-toggle-switch data-entity="${E.hotWater}" label="Hot water" description="Service Boiler2" hasdescription externalcontrol hasbottomdivider hasicon><obi-water-google slot="icon"></obi-water-google></obc-toggle-switch>
        <obc-toggle-switch data-entity="${E.heating}" label="Heating demand" description="Service Boiler2" hasdescription externalcontrol hasbottomdivider hasicon><obi-heat-google slot="icon"></obi-heat-google></obc-toggle-switch>
        <div class="row"><span class="k">MVHR</span><span class="v" id="mvhrS">–</span><span class="v" id="mvhrP">–</span></div>
      </section>
      <section class="panel">
        <div class="ph"><h2>EV charger</h2><span class="sub">OpenEVSE</span></div>
        <div class="readouts" style="margin-top:0">${this.ro('evS', 'Status', '')}${this.ro('evP', 'Power', 'kW', 'enh')}${this.ro('evA', 'Current', 'A')}
          ${this.ro('evKwh', 'Session', 'kWh')}</div>
        <div class="tags" id="evTags" style="margin-top:10px"></div>
      </section>
      <section class="panel wide">
        <div class="ph"><h2>Trend · 24 h</h2><span class="sub" id="trendSub"></span></div>
        <div class="trend" id="trend"></div>
        <div class="legend"><span><i style="background:var(--instrument-regular-primary-color)"></i>Grid import</span>
          <span><i style="background:var(--instrument-enhanced-primary-color)"></i>Solar</span></div>
      </section>
    </div>`;
  }
  _wire_engine(main) {
    for (const sw of main.querySelectorAll('obc-toggle-switch[data-entity]')) sw.addEventListener('input', () => this.toggle(sw.dataset.entity));
    const switches = [...main.querySelectorAll('obc-toggle-switch[data-entity]')];
    const gG = main.querySelector('#gGauge'), pvG = main.querySelector('#pvGauge');
    this.bind(() => {
      const g = this.n(E.grid) / 1000;
      gG.value = Number.isFinite(g) ? Math.max(0, Math.min(10, g)) : 0;
      this.setRo('gP', Number.isFinite(g) ? Math.abs(g) : NaN, 'kW', 2);
      main.querySelector('#gP').previousElementSibling.textContent = g < 0 ? 'Export' : 'Import';
      main.querySelector('#gDir').textContent = Number.isFinite(g) ? (g < 0 ? 'exporting' : 'importing') : '';
      this.setRo('gV', this.n(E.gridV), 'V', 0); this.setRo('gA', this.n(E.gridA), 'A', 1);
      this.setRo('gCost', this.n(E.gridCost), '£', 2);
      const pv = this.n(E.solar) / 1000;
      pvG.value = Number.isFinite(pv) ? Math.max(0, Math.min(4, pv)) : 0;
      this.setRo('pvP', pv, 'kW', 2); this.setRo('pvDay', this.n(E.solarDay) / 1000, 'kWh', 2);
      this.setRo('pvPct', pv / 3.68 * 100, '%', 0);
      main.querySelector('#pvStat').textContent = this.s(E.solarStatus)?.state ?? '';
      this.setRo('tNow', this.n(E.rate) * 100, 'p/kWh', 1); this.setRo('tNext', this.n(E.nextRate) * 100, 'p/kWh', 1);
      this.setRo('tCo2', this.n(E.gridCo2), 'g/kWh', 0);
      main.querySelector('#tTags').innerHTML = this.on(E.offPeak) ? '<obc-tag label="OFF-PEAK" color="green"></obc-tag>'
        : '<obc-tag label="PEAK" color="orange"></obc-tag>';
      LOADS.forEach(([, id, max], i) => {
        const v = this.n(id), bar = main.querySelector('#lb' + i);
        bar.style.width = Number.isFinite(v) ? `${Math.max(0, Math.min(100, v / max * 100))}%` : '0';
        bar.classList.toggle('hi', v > max * 0.5);
        main.querySelector('#lv' + i).textContent = Number.isFinite(v) ? Math.round(Math.max(0, v)) : '–';
      });
      for (const sw of switches) { const s = this.s(sw.dataset.entity); sw.checked = s?.state === 'on'; sw.disabled = bad(s); }
      main.querySelector('#mvhrS').textContent = this.on(E.mvhrSw) ? 'RUNNING' : 'STOPPED';
      const mv = this.n(E.mvhr); main.querySelector('#mvhrP').innerHTML = Number.isFinite(mv) ? `${Math.round(mv)}<small>W</small>` : '–';
      this.setRo('evS', (this.s(E.evStatus)?.state ?? '–').toUpperCase());
      this.setRo('evP', this.n(E.ev) / 1000, 'kW', 2); this.setRo('evA', this.n(E.evAmps), 'A', 1); this.setRo('evKwh', this.n(E.evSession), 'kWh', 1);
      main.querySelector('#evTags').innerHTML = this.on(E.evConn) ? '<obc-tag label="VEHICLE CONNECTED" color="blue"></obc-tag>'
        : '<obc-tag label="NO VEHICLE" color="gray"></obc-tag>';
    });
    this._loadTrend(main.querySelector('#trend'), main.querySelector('#trendSub'));
  }

  async _loadTrend(el, sub) {
    if (!this._hass?.callWS) { sub.textContent = 'history unavailable'; return; }
    const end = new Date(), start = new Date(end - 24 * 3600e3);
    try {
      const r = await this._hass.callWS({ type: 'history/history_during_period', start_time: start.toISOString(), end_time: end.toISOString(),
        entity_ids: [E.grid, E.solar], minimal_response: true, no_attributes: true, significant_changes_only: false });
      const series = [E.grid, E.solar].map((id) => (r[id] || []).map((p) => [(p.lu ?? p.lc) * 1000, parseFloat(p.s)]).filter(([, v]) => Number.isFinite(v)));
      this._drawTrend(el, series, +start, +end);
      sub.textContent = `${dayStr(start)} ${hhmm(start)} – ${hhmm(end)}`;
    } catch (e) { sub.textContent = 'history unavailable'; }
  }
  _drawTrend(el, series, t0, t1) {
    const W = Math.max(300, el.clientWidth || 800), H = el.clientHeight || 220, L = 44, R = 8, T = 8, B = 22;
    const vmax = Math.max(1000, ...series.flat().map(([, v]) => v)) / 1000;
    const top = Math.ceil(vmax / 2) * 2;
    const X = (t) => L + (t - t0) / (t1 - t0) * (W - L - R), Y = (v) => T + (1 - Math.max(0, v / 1000) / top) * (H - T - B);
    const path = (pts) => {
      if (!pts.length) return '';
      let d = `M${X(Math.max(t0, pts[0][0])).toFixed(1)},${Y(pts[0][1]).toFixed(1)}`, prev = pts[0][1];
      for (const [t, v] of pts.slice(1)) { const x = X(t).toFixed(1); d += `H${x}V${Y(v).toFixed(1)}`; prev = v; }
      return d + `H${X(t1).toFixed(1)}`;
    };
    let s = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">`;
    for (let v = 0; v <= top; v += top <= 4 ? 1 : 2) s += `<line class="gl" x1="${L}" x2="${W - R}" y1="${Y(v * 1000)}" y2="${Y(v * 1000)}"/><text x="${L - 6}" y="${Y(v * 1000) + 4}" text-anchor="end">${v} kW</text>`;
    for (let h = Math.ceil(t0 / 3600e3 / 3) * 3; h * 3600e3 <= t1; h += 3) {
      const t = h * 3600e3; s += `<text x="${X(t)}" y="${H - 6}" text-anchor="middle">${hhmm(new Date(t))}</text>`;
    }
    const g = path(series[0]);
    if (g) s += `<path class="s1f" d="${g}V${Y(0)}H${X(Math.max(t0, series[0][0][0]))}Z"/><path class="s1" d="${g}"/>`;
    const p = path(series[1]); if (p) s += `<path class="s2" d="${p}"/>`;
    s += `<line class="ax" x1="${L}" x2="${W - R}" y1="${Y(0)}" y2="${Y(0)}"/></svg>`;
    el.innerHTML = s;
  }

  // ================================================================ ALERTS
  _alerts() {
    const out = [], since = (id) => { const s = this.s(id); return s ? new Date(s.last_changed) : new Date(); };
    const add = (id, type, title, desc, ent) => out.push({ id, type, title, desc, since: since(ent) });
    const lights = this.D.lights.map((l) => l.entity);
    const off = lights.filter((e) => bad(this.s(e)));
    if (off.length) add('relays', 'alarm', 'Lighting controller offline', `${off.length} of ${lights.length} light circuits unavailable. Check the Service Lights ESP32 and its I²C wiring.`, off[0]);
    if (this.on(E.lockJam)) add('lockjam', 'alarm', 'Front door lock jammed', 'Conexis L1 reports a jam.', E.lockJam);
    if (this.s(E.lockNode)?.state === 'dead') add('locknode', 'warning', 'Front door lock not responding', 'Z-Wave node 5 is dead, so the lock state shown may be stale.', E.lockNode);
    if (this.on(E.lockBattNow)) add('lockbatt', 'warning', 'Front door lock battery empty', 'Charge or replace the Conexis L1 battery now.', E.lockBattNow);
    else if (this.on(E.lockBatt)) add('lockbatt', 'caution', 'Front door lock battery low', 'Conexis L1 says charge the battery soon.', E.lockBatt);
    const co2 = this.n(E.co2);
    if (co2 > 1500) add('co2', 'warning', `CO₂ high: ${Math.round(co2)} ppm`, 'Utility room. Ventilate.', E.co2);
    else if (co2 > 1000) add('co2', 'caution', `CO₂ raised: ${Math.round(co2)} ppm`, 'Utility room.', E.co2);
    const hum = this.n(E.hum);
    if (hum > 75) add('hum', 'caution', `Humidity high: ${Math.round(hum)} %`, 'Utility room.', E.hum);
    const v = this.n(E.gridV);
    if (v && (v < 216 || v > 253)) add('volts', 'warning', `Grid voltage out of range: ${Math.round(v)} V`, 'UK supply limits are 216–253 V.', E.gridV);
    for (const [t, id] of OVERPOWER) if (this.on(id)) add('op-' + id, 'warning', t, id, id);
    for (const [t, id] of WATCH) { const s = this.s(id); if (s && bad(s)) add('off-' + id, 'caution', `${t} offline`, `${id} is ${s.state}.`, id); }
    return out.sort((a, b) => SEV[b.type] - SEV[a.type] || b.since - a.since);
  }
  _ackKey(a) { return `${a.id}@${+a.since}`; }
  _ackAll() { for (const a of this._alerts()) this._acks.add(this._ackKey(a)); this._saveAcks(); this._updateAlerts(); }
  _ack(key) { this._acks.add(key); this._saveAcks(); this._updateAlerts(); }
  _saveAcks() {
    const live = new Set(this._alerts().map((a) => this._ackKey(a)));
    this._acks = new Set([...this._acks].filter((k) => live.has(k)));
    store.set('acks', [...this._acks]);
  }
  _alertItems(alerts) {
    return alerts.map((a) => {
      const acked = this._acks.has(this._ackKey(a));
      return `<obc-alert-menu-item data-key="${esc(this._ackKey(a))}" title="${esc(a.title)}" description="${esc(a.desc)}"
        day="${dayStr(a.since)}" time="${hhmm(a.since)}" status="${acked ? 'acknowledged' : 'unacknowledged'}" size="double-line">
        <obc-alert-icon slot="alert-icon" type="${a.type}" ${acked ? 'acknowledged' : ''} active></obc-alert-icon></obc-alert-menu-item>`;
    }).join('');
  }
  _updateAlerts() {
    if (!this.D) return;
    const alerts = this._alerts();
    const sig = JSON.stringify(alerts.map((a) => [this._ackKey(a), this._acks.has(this._ackKey(a))]));
    const btn = this.$('alertBtn');
    const unacked = alerts.filter((a) => !this._acks.has(this._ackKey(a)));
    btn.nAlerts = alerts.length;
    btn.alertType = alerts.length ? alerts[0].type : undefined;
    btn.blinking = unacked.some((a) => a.type !== 'caution');
    if (sig === this._alertSig) return;
    this._alertSig = sig;
    const wire = (root) => root.querySelectorAll('obc-alert-menu-item').forEach((it) => it.addEventListener('ack-click', () => this._ack(it.dataset.key)));
    const menu = this.$('alertMenu');
    menu.innerHTML = this._alertItems(alerts) +
      '<span slot="empty-unacked-title">No unacknowledged alerts</span><span slot="empty-all-title">All clear</span><span slot="empty-all-description">Nothing needs attention.</span>';
    wire(menu);
    const list = this._root.getElementById('alertList');
    if (list) {
      list.innerHTML = alerts.length ? this._alertItems(alerts) : '<div class="empty"><b>All clear</b>Nothing in the house needs attention.</div>';
      wire(list);
      const cnt = this._root.getElementById('alertCount');
      if (cnt) cnt.textContent = `${alerts.length} active · ${unacked.length} unacknowledged`;
    }
  }
  _page_alerts() {
    return `<div class="grid"><section class="panel wide">
      <div class="ph"><h2>Active alerts</h2><span class="sub" id="alertCount"></span>
        <obc-button variant="normal" id="ackAll">Acknowledge all</obc-button></div>
      <div class="alist" id="alertList"></div>
      <div class="note">Alerts are worked out live from Home Assistant states: the lighting controller, the front door lock, air quality,
        grid voltage, overload flags and devices that have dropped off the network. Acknowledging is remembered on this device only.</div>
    </section></div>`;
  }
  _wire_alerts(main) {
    this._alertSig = null;
    main.querySelector('#ackAll').addEventListener('click', () => this._ackAll());
  }
}

if (!customElements.get('bridge-card')) {
  customElements.define('bridge-card', BridgeCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'bridge-card', name: 'Bridge', description: 'OpenBridge-style ship\'s bridge console for the house: lighting mimic, instruments, engine room, alerts.' });
}
