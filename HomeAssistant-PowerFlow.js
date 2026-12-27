/*
 * PowerFlow Card   custom:powerflow-card   v1.0.0
 * https://github.com/cnekola/HomeAssistant-PowerFlow
 * Netz, PV, Gas, Wasser und Haus live mit animiertem Fluss, dazu die größten Verbraucher.
 * Karten ohne gewählte Entität werden ausgeblendet. MIT-Lizenz.
 */
(() => {
  const VERSION = '1.0.0';
  const PAL = ['#d946ef', '#2dd4bf'];
  const ICONS = [['geschirr', 'mdi:dishwasher'], ['waschmasch', 'mdi:washing-machine'], ['trockner', 'mdi:tumble-dryer'], ['kühl', 'mdi:fridge'], ['backofen', 'mdi:stove'], ['mikrowelle', 'mdi:microwave'], ['airfryer', 'mdi:pot-steam'], ['aquarium', 'mdi:fish'], ['drucker', 'mdi:printer-3d'], ['synology', 'mdi:nas'], ['entfeuchter', 'mdi:air-humidifier'], ['klima', 'mdi:air-conditioner'], ['lüftung', 'mdi:fan'], ['pc', 'mdi:desktop-tower-monitor'], ['mediacenter', 'mdi:television-box'], ['tv', 'mdi:television'], ['ladestation', 'mdi:power-plug'], ['bügel', 'mdi:iron'], ['heizung', 'mdi:radiator'], ['licht', 'mdi:lightbulb']];
  const DUR = [9, 6.5, 4.5, 3]; // Sekunden pro Durchlauf je Leistungsstufe (ruhig)
  const nf = (d) => new Intl.NumberFormat('de-AT', { minimumFractionDigits: d, maximumFractionDigits: d });
  const nf0 = nf(0);
  const nf1 = nf(1);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const clamp = (v, a, b, d) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(Math.max(n, a), b) : d;
  };
  const num = (s) => {
    const v = parseFloat(s && s.state);
    return Number.isFinite(v) ? v : null;
  };
  const watts = (s) => {
    const v = num(s);
    if (v === null) return null;
    return ((s.attributes || {}).unit_of_measurement === 'kW') ? v * 1000 : v;
  };
  const nf2 = nf(2);
  /* Tageswert (Energie/Menge) mit passender Einheit */
  const fmtDay = (s) => {
    const v = num(s);
    if (v === null) return '';
    const u = ((s.attributes || {}).unit_of_measurement || '').trim();
    if (u === 'Wh') return `heute ${nf2.format(v / 1000)} kWh`;
    if (u === 'L') return v >= 1000 ? `heute ${nf2.format(v / 1000)} m³` : `heute ${nf0.format(v)} L`;
    if (u === 'kWh' || u === 'm³') return `heute ${nf2.format(v)} ${u}`;
    return `heute ${nf2.format(v)}${u ? ` ${u}` : ''}`;
  };
  const fmtW = (w) => (w === null ? '–' : Math.abs(w) >= 1000 ? `${nf1.format(w / 1000)} kW` : `${nf0.format(w)} W`);
  const lvl = (w) => (w > 1500 ? 3 : w > 500 ? 2 : w > 100 ? 1 : 0);
  const iconFor = (s, name) => {
    if (s.attributes && s.attributes.icon) return s.attributes.icon;
    const n = name.toLowerCase();
    const m = ICONS.find((x) => n.includes(x[0]));
    return m ? m[1] : 'mdi:flash';
  };

  const CSS = `
    :host { display:block; }
    ha-card { padding:12px 14px 14px; }
    .title { font-size:1.15em; margin-bottom:4px; }
    .fl { position:relative; width:100%; container-type:inline-size; }
    svg { position:absolute; inset:0; width:100%; height:100%; }
    .nd { position:absolute; transform:translate(-50%,-50%); aspect-ratio:1; border-radius:50%; box-sizing:border-box;
          border:1.5px solid var(--c); display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; }
    .nd.big { border-width:3.5px; }
    .nd ha-icon { --mdc-icon-size:clamp(14px,3.6cqw,22px); color:var(--c); display:flex; }
    .v { font-size:clamp(9px,2.1cqw,13px); line-height:1.15; color:var(--primary-text-color); white-space:nowrap; }
    .lb { position:absolute; left:50%; transform:translateX(-50%); white-space:nowrap; font-size:clamp(9px,1.9cqw,12px);
          color:color-mix(in srgb, var(--primary-text-color) 82%, transparent); max-width:19cqw; overflow:hidden; text-overflow:ellipsis; }
    .td { display:block; font-size:0.9em; opacity:0.75; }
    .lb.up { bottom:calc(100% + 3px); } .lb.dn { top:calc(100% + 3px); }
    .lb.rt { left:calc(100% + 7px); top:50%; transform:translateY(-50%); max-width:23cqw; }
    .msg { padding:24px 0; text-align:center; color:color-mix(in srgb, var(--primary-text-color) 82%, transparent); }
    @media (prefers-reduced-motion: reduce) { .dots { display:none; } }
  `;

  class PowerFlowCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this._c = {};
      this._sig = null;
    }

    static getStubConfig() {
      return {};
    }

    getCardSize() {
      return 6;
    }

    getGridOptions() {
      return { columns: 12, rows: 'auto', min_columns: 6 };
    }

    setConfig(config) {
      this._c = { ...config };
      this._sig = null;
      this.shadowRoot.innerHTML = `<style>${CSS}</style><ha-card><div class="title"></div><div id="body"></div></ha-card>`;
      this.shadowRoot.querySelector('.title').textContent = config.title || 'Energieverteilung';
      if (this._hass) this._update();
    }

    set hass(h) {
      this._hass = h;
      this._update();
    }

    _devices(n) {
      const c = this._c;
      const st = this._hass.states || {};
      const minW = clamp(c.min_watt, 0, 1000, 5);
      const excl = new Set([c.grid_entity, c.solar_entity, c.home_entity, ...(Array.isArray(c.exclude) ? c.exclude : [])].filter(Boolean));
      let re = null;
      if (c.device_pattern) {
        try { re = new RegExp(c.device_pattern); } catch (e) { re = null; }
      }
      const out = [];
      for (const [id, s] of Object.entries(st)) {
        if (!id.startsWith('sensor.') || excl.has(id)) continue;
        const a = s.attributes || {};
        const ok = re ? re.test(id) : a.device_class === 'power' && (a.unit_of_measurement === 'W' || a.unit_of_measurement === 'kW');
        if (!ok) continue;
        const w = watts(s);
        if (w === null || w < minW) continue;
        out.push({ id, w, s });
      }
      out.sort((a, b) => b.w - a.w);
      return out.slice(0, n);
    }

    _update() {
      if (!this._hass || !this.shadowRoot.getElementById('body')) return;
      const c = this._c;
      const st = this._hass.states || {};
      const N = clamp(c.device_count, 3, 8, 5);
      const devs = this._devices(N);
      const g = c.grid_entity ? watts(st[c.grid_entity]) : undefined;
      const pv = c.solar_entity ? watts(st[c.solar_entity]) : undefined;
      const home = c.home_entity ? watts(st[c.home_entity]) : undefined;
      const gasPct = c.gas_entity ? num(st[c.gas_entity]) : undefined;
      const gas = gasPct === undefined ? undefined : gasPct === null ? null : (gasPct / 100) * clamp(c.gas_power_kw, 1, 100, 14) * 1000;
      const water = c.water_entity ? num(st[c.water_entity]) : undefined;
      const v = { g, pv, home, gas, water };
      const texts = this._texts(v, devs);
      for (const [k, e] of [['gT', c.grid_today_entity], ['pvT', c.solar_today_entity], ['gasT', c.gas_today_entity], ['waterT', c.water_today_entity]]) texts[k] = e && st[e] ? fmtDay(st[e]) : '';
      // Struktur-Signatur: nur wenn sich Aufbau oder Animationsstufe ändert, wird neu gezeichnet.
      // Reine Wertänderungen aktualisieren nur die Texte, damit die Animation nicht neu startet.
      const structSig = JSON.stringify([N, c.animated !== false, ['gT', 'pvT', 'gasT', 'waterT'].map((k) => (texts[k] ? 1 : 0)), [g, pv, home, gas, water].map((x) => (x === undefined ? 0 : 1)),
        g === undefined || g === null ? 0 : g > 5 ? lvl(g) + 1 : g < -5 ? -(lvl(-g) + 1) : 0,
        pv ? (pv > 5 ? lvl(pv) + 1 : 0) : 0, gas ? lvl(gas) + 1 : 0, water ? 1 : 0,
        devs.map((d) => [d.id, lvl(d.w)])]);
      if (structSig !== this._sig) {
        this._sig = structSig;
        this._draw(N, devs, v, texts);
      } else {
        const body = this.shadowRoot.getElementById('body');
        body.querySelectorAll('[data-k]').forEach((el) => {
          const t = texts[el.dataset.k];
          if (t !== undefined && el.textContent !== t) el.textContent = t;
        });
      }
    }

    _texts(v, devs) {
      const t = {
        g: fmtW(v.g), pv: fmtW(v.pv), home: v.home === undefined ? '' : fmtW(v.home),
        gas: v.gas === null ? '–' : v.gas > 0 ? `~${nf1.format(v.gas / 1000)} kW` : '0 kW',
        water: v.water === null ? '–' : v.water > 0 ? `${nf1.format(v.water)} L/min` : '0 L/min',
      };
      devs.forEach((d, i) => { t[`d${i}`] = fmtW(d.w); });
      return t;
    }

    _draw(N, devs, v, texts) {
      const body = this.shadowRoot.getElementById('body');
      const anim = this._c.animated !== false;
      const has = (x) => x !== undefined;
      if (!has(v.g) && !has(v.pv) && !has(v.home) && !has(v.gas) && !has(v.water) && !devs.length) {
        body.innerHTML = '<div class="msg">Keine Daten. Bitte Entitäten im Editor wählen.</div>';
        return;
      }
      const SP = 65; // Abstand der Verbraucher
      const span = (N - 1) * SP;
      const midY = Math.max(215, span / 2 + 60);
      const topY = midY - 125;
      const botY = midY + 135;
      const H = Math.max(botY + 62, midY + span / 2 + 50);
      const X = { g: 60, pv: 190, home: 300, bus: 395, dev: 450 };
      const pct = (x) => (x / 6.2).toFixed(3);
      const py = (y) => ((y / H) * 100).toFixed(3);
      let svg = '';
      let dots = '';
      const line = (d, col, on) => `<path d="${d}" stroke="${col}" stroke-width="1.5" fill="none" opacity="${on ? 1 : 0.3}"/>`;
      const flow = (path, col, level) => {
        if (!anim) return;
        const dur = DUR[level];
        for (let k = 0; k < 2; k += 1) {
          dots += `<circle r="3.6" fill="${col}"><animateMotion dur="${dur}s" begin="-${(k * dur / 2).toFixed(2)}s" repeatCount="indefinite" path="${path}"/></circle>`;
        }
      };
      if (has(v.g)) {
        svg += line(`M92 ${midY} H262`, '#4a7ba6', Math.abs(v.g || 0) > 5);
        if (v.g > 5) flow(`M92 ${midY} H262`, '#4a90c2', lvl(v.g));
        else if (v.g < -5) flow(`M262 ${midY} H92`, '#4a90c2', lvl(-v.g));
      }
      if (has(v.pv)) {
        svg += line(`M${X.pv} ${topY + 32} V${midY - 25} Q${X.pv} ${midY} 235 ${midY}`, '#f59e0b', (v.pv || 0) > 5);
        if (v.pv > 5) flow(`M${X.pv} ${topY + 32} V${midY - 25} Q${X.pv} ${midY} 235 ${midY} H262`, '#f59e0b', lvl(v.pv));
      }
      if (has(v.gas)) {
        svg += line(`M${X.home} ${topY + 32} V${midY - 46}`, '#c2415d', (v.gas || 0) > 0)
          + `<path d="M${X.home - 4} ${midY - 52} L${X.home} ${midY - 44} L${X.home + 4} ${midY - 52}" fill="#c2415d"/>`;
        if (v.gas > 0) flow(`M${X.home} ${topY + 32} V${midY - 46}`, '#c2415d', lvl(v.gas));
      }
      if (has(v.water)) {
        svg += line(`M${X.home} ${botY - 32} V${midY + 38}`, '#22b8cf', (v.water || 0) > 0);
        if (v.water > 0) flow(`M${X.home} ${botY - 32} V${midY + 38}`, '#22b8cf', 1);
      }
      const n = devs.length;
      const ys = devs.map((_, i) => midY - ((n - 1) * SP) / 2 + i * SP);
      if (n) {
        const r = n > 1 ? Math.min(14, (ys[n - 1] - ys[0]) / 2) : 0;
        const b = X.bus;
        let bus = `M338 ${midY} H${b}`;
        if (n > 1) {
          bus += ` M${X.dev - 28} ${ys[0]} H${b + r} Q${b} ${ys[0]} ${b} ${ys[0] + r} V${ys[n - 1] - r} Q${b} ${ys[n - 1]} ${b + r} ${ys[n - 1]} H${X.dev - 28}`;
          ys.slice(1, -1).forEach((y) => { bus += ` M${b} ${y} H${X.dev - 28}`; });
        } else {
          bus += ` H${X.dev - 28}`;
        }
        svg += `<path d="${bus}" stroke="#8a6fb0" stroke-width="1.5" fill="none"/>`;
        devs.forEach((d, i) => {
          const y = ys[i];
          let p;
          if (Math.abs(y - midY) < 0.5) p = `M338 ${midY} H${X.dev - 28}`;
          else if (i === 0) p = `M338 ${midY} H${b} V${y + r} Q${b} ${y} ${b + r} ${y} H${X.dev - 28}`;
          else if (i === n - 1) p = `M338 ${midY} H${b} V${y - r} Q${b} ${y} ${b + r} ${y} H${X.dev - 28}`;
          else p = `M338 ${midY} H${b} V${y} H${X.dev - 28}`;
          flow(p, PAL[i % 2], lvl(d.w));
        });
      }
      let nodes = '';
      const node = (x, y, r, col, icon, key, label, pos, big, title, tk) => `<div class="nd${big ? ' big' : ''}" style="left:${pct(x)}%;top:${py(y)}%;width:${((2 * r) / 6.2).toFixed(3)}%;--c:${col}" title="${esc(title || label)}"><ha-icon icon="${esc(icon)}"></ha-icon><span class="v" data-k="${key}">${esc(texts[key] || '')}</span><span class="lb ${pos}">${esc(label)}${tk && texts[tk] ? `<span class="td" data-k="${tk}">${esc(texts[tk])}</span>` : ''}</span></div>`;
      if (has(v.g)) nodes += node(X.g, midY, 32, '#4a90c2', 'mdi:transmission-tower', 'g', 'Netz', 'dn', false, undefined, 'gT');
      if (has(v.pv)) nodes += node(X.pv, topY, 32, '#f59e0b', 'mdi:solar-power', 'pv', 'PV', 'up', false, undefined, 'pvT');
      if (has(v.gas)) nodes += node(X.home, topY, 32, '#c2415d', 'mdi:fire', 'gas', 'Gas', 'up', false, 'Gas (geschätzt aus Brennerleistung)', 'gasT');
      nodes += node(X.home, midY, 38, '#4a90c2', 'mdi:home', 'home', 'Haus', 'dn', true);
      if (has(v.water)) nodes += node(X.home, botY, 32, '#22b8cf', 'mdi:water', 'water', 'Wasser', 'dn', false, undefined, 'waterT');
      devs.forEach((d, i) => {
        const a = d.s.attributes || {};
        const name = (a.friendly_name || d.id).replace(/^Shelly /, '').replace(/ (Leistung|Power)$/, '');
        nodes += node(X.dev, ys[i], 28, PAL[i % 2], iconFor(d.s, name), `d${i}`, name, 'rt', false, `${name}: ${fmtW(d.w)}`);
      });
      body.innerHTML = `<div class="fl" style="aspect-ratio:620/${H}"><svg viewBox="0 0 620 ${H}" preserveAspectRatio="none" aria-hidden="true">${svg}<g class="dots">${dots}</g></svg>${nodes}</div>`;
    }
  }

  const LABELS = {
    title: 'Titel', grid_entity: 'Netz (Leistung)', solar_entity: 'PV (Leistung)', home_entity: 'Haus gesamt (Leistung)',
    gas_entity: 'Gas: Brennerleistung (%)', gas_power_kw: 'Gas: Nennleistung der Therme (kW)', water_entity: 'Wasser: Durchfluss',
    grid_today_entity: 'Netz: Tageswert (heute)', solar_today_entity: 'PV: Tageswert (heute)', gas_today_entity: 'Gas: Tageswert (heute)', water_today_entity: 'Wasser: Tageswert (heute)',
    device_count: 'Anzahl Verbraucher', min_watt: 'Mindestleistung Verbraucher (W)', device_pattern: 'Verbraucher: Filter (RegEx, leer = alle Leistungssensoren)',
    exclude: 'Verbraucher ausschließen', animated: 'Fluss animieren',
  };

  class PowerFlowCardEditor extends HTMLElement {
    constructor() {
      super();
      this._config = {};
    }

    setConfig(c) {
      this._config = c;
      this._render();
    }

    set hass(h) {
      this._hass = h;
      if (this._form) this._form.hass = h;
    }

    _render() {
      if (!this._form) {
        this._form = document.createElement('ha-form');
        this._form.computeLabel = (s) => LABELS[s.name] || s.name;
        this._form.addEventListener('value-changed', (ev) => {
          ev.stopPropagation();
          const config = { ...this._config, ...ev.detail.value };
          for (const k of Object.keys(config)) if (config[k] === '' || config[k] === undefined || config[k] === null) delete config[k];
          this._config = config;
          this.dispatchEvent(new CustomEvent('config-changed', { detail: { config }, bubbles: true, composed: true }));
        });
        this.append(this._form);
      }
      const ent = { entity: { domain: 'sensor' } };
      this._form.hass = this._hass;
      this._form.schema = [
        { name: 'title', selector: { text: {} } },
        { name: 'grid_entity', selector: ent },
        { name: 'solar_entity', selector: ent },
        { name: 'home_entity', selector: ent },
        { name: 'gas_entity', selector: ent },
        { name: 'gas_power_kw', selector: { number: { min: 1, max: 100, step: 0.5, mode: 'box' } } },
        { name: 'water_entity', selector: ent },
        { name: 'grid_today_entity', selector: ent },
        { name: 'solar_today_entity', selector: ent },
        { name: 'gas_today_entity', selector: ent },
        { name: 'water_today_entity', selector: ent },
        { name: 'device_count', selector: { number: { min: 3, max: 8, step: 1, mode: 'slider' } } },
        { name: 'min_watt', selector: { number: { min: 0, max: 1000, step: 1, mode: 'box' } } },
        { name: 'device_pattern', selector: { text: {} } },
        { name: 'exclude', selector: { entity: { domain: 'sensor', multiple: true } } },
        { name: 'animated', selector: { boolean: {} } },
      ];
      this._form.data = { device_count: 5, min_watt: 5, gas_power_kw: 14, animated: true, ...this._config };
    }
  }

  PowerFlowCard.getConfigElement = () => document.createElement('powerflow-card-editor');
  if (!customElements.get('powerflow-card')) customElements.define('powerflow-card', PowerFlowCard);
  if (!customElements.get('powerflow-card-editor')) customElements.define('powerflow-card-editor', PowerFlowCardEditor);
  console.info(`PowerFlow Card ${VERSION}`);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: 'powerflow-card',
    name: 'PowerFlow',
    description: 'Netz, PV, Gas, Wasser und Haus live mit animiertem Fluss, dazu die größten Verbraucher dynamisch',
    preview: true,
  });
})();
