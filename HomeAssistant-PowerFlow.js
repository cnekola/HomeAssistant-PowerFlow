/*
 * PowerFlow Card   custom:powerflow-card   v1.5.0
 * https://github.com/cnekola/HomeAssistant-PowerFlow
 * Netz, PV, Gas, Wasser und Haus live mit animiertem Fluss, dazu die größten Verbraucher.
 * Karten ohne gewählte Entität werden ausgeblendet. MIT-Lizenz.
 */
(() => {
  const VERSION = '1.5.0';
  // Vorschlagsfarben für die Verbraucher (Platz 1 bis 8), bewusst ohne Orange, Rot, Blau und Grau der festen Kreise
  const PAL = ['#d946ef', '#2dd4bf', '#a3e635', '#f472b6', '#8b5cf6', '#facc15', '#4ade80', '#c08457'];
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
  /* Tageswert (Energie/Menge) mit passender Einheit; ab 10 nur eine Nachkommastelle */
  const fmtDay = (s) => {
    const v = num(s);
    if (v === null) return '';
    let u = ((s.attributes || {}).unit_of_measurement || '').trim();
    let x = v;
    if (u === 'Wh') { x = v / 1000; u = 'kWh'; }
    else if (u === 'L' && v >= 1000) { x = v / 1000; u = 'm³'; }
    const f = u === 'L' ? (x < 10 && x % 1 ? nf1 : nf0) : Math.abs(x) >= 10 ? nf1 : nf2;
    return `${f.format(x)}${u ? ` ${u}` : ''}`;
  };
  const GREY = 'var(--disabled-color, #6f7780)';
  /* Farbe aus dem Editor ([r,g,b]) oder YAML (#hex, Name, rgb()) */
  const color = (v, d) => {
    if (Array.isArray(v) && v.length === 3) return `rgb(${v.map((n) => clamp(n, 0, 255, 0)).join(',')})`;
    return typeof v === 'string' && /^(#[0-9a-fA-F]{3,8}|[a-zA-Z]+|rgba?\([\d\s.,%]+\))$/.test(v) ? v : d;
  };
  const KINDS = {
    grid: { key: 'g', name: 'Netz', icon: 'mdi:transmission-tower', color: '#9ca3af' },
    solar: { key: 'pv', name: 'PV', icon: 'mdi:solar-power', color: '#f59e0b' },
    gas: { key: 'gas', name: 'Gas', icon: 'mdi:fire', color: '#ef4444' },
    water: { key: 'water', name: 'Wasser', icon: 'mdi:water', color: '#3b82f6' },
    home: { key: 'home', name: 'Haus', icon: 'mdi:home', color: '#9ca3af' },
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
          border:clamp(2px,.55cqw,3.5px) solid var(--c); display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; gap:clamp(1px,.4cqw,3px); }
    .nd.ring { border-color:transparent; }
    .nd[data-e], .td[data-e] { cursor:pointer; }
    .nd ha-icon { --mdc-icon-size:clamp(14px,4.6cqw,36px); color:var(--c); display:flex; flex-shrink:0; height:var(--mdc-icon-size); }
    .nd.dev ha-icon { --mdc-icon-size:clamp(13px,3.9cqw,30px); }
    .v { font-size:clamp(9px,2.4cqw,18px); line-height:1.15; color:var(--vc, var(--primary-text-color)); white-space:nowrap; }
    .nd.dev .v { font-size:clamp(9px,2.2cqw,17px); }
    .lb { position:absolute; left:50%; transform:translateX(-50%); white-space:nowrap; font-size:clamp(9px,2.1cqw,16px);
          color:color-mix(in srgb, var(--primary-text-color) 82%, transparent); max-width:19cqw; overflow:hidden; text-overflow:ellipsis; }
    .td { font-size:clamp(8px,2cqw,15px); line-height:1.15; white-space:nowrap; color:var(--primary-text-color); }
    .lb.up { bottom:calc(100% + 3px); } .lb.dn { top:calc(100% + 3px); }
    .lb.br { left:85%; top:88%; transform:none; }
    .lb.rt { left:calc(100% + 6px); top:50%; transform:translateY(-50%); width:max-content; max-width:calc(22cqw - 8px);
             white-space:normal; overflow-wrap:anywhere; text-align:left; line-height:1.15; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; }
    .msg { padding:24px 0; text-align:center; color:color-mix(in srgb, var(--primary-text-color) 82%, transparent); }
    @media (prefers-reduced-motion: reduce) { .dots { display:none; } }
  `;

  class PowerFlowCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this._c = {};
      this._sig = null;
      this.shadowRoot.addEventListener('click', (ev) => {
        const el = ev.target.closest && ev.target.closest('[data-e]');
        if (!el) return;
        this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId: el.dataset.e }, bubbles: true, composed: true }));
      });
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
      for (const [k, e] of [['gT', c.grid_today_entity], ['pvT', c.solar_today_entity], ['gasT', c.gas_today_entity], ['waterT', c.water_today_entity], ['homeT', c.home_today_entity]]) texts[k] = e && st[e] ? fmtDay(st[e]) : '';
      // Struktur-Signatur: nur wenn sich Aufbau oder Animationsstufe ändert, wird neu gezeichnet.
      // Reine Wertänderungen aktualisieren nur die Texte, damit die Animation nicht neu startet.
      const structSig = JSON.stringify([N, c.animated !== false, ['gT', 'pvT', 'gasT', 'waterT', 'homeT'].map((k) => (texts[k] ? 1 : 0)), [g, pv, home, gas, water].map((x) => (x === undefined ? 0 : 1)),
        g === undefined || g === null ? 0 : g > 5 ? lvl(g) + 1 : g < -5 ? -(lvl(-g) + 1) : 0,
        pv ? (pv > 5 ? lvl(pv) + 1 : 0) : 0, gas ? lvl(gas) + 1 : 0, water ? 1 : 0,
        this._share(g, pv),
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

    /* PV-Anteil am Verbrauch in Prozent (null = nicht berechenbar) */
    _share(g, pv) {
      if (typeof g !== 'number' || typeof pv !== 'number') return null;
      const a = Math.max(g, 0);
      const b = Math.max(pv, 0);
      return a + b > 0 ? Math.round((b / (a + b)) * 100) : null;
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
      const c = this._c;
      const SP = 70; // Abstand der Verbraucher
      const span = (N - 1) * SP;
      const DR = 32;
      const HR = 50;
      const R = 44;
      const hasTop = has(v.pv) || has(v.gas);
      /* nur so viel Rand, wie Kreise und Beschriftungen brauchen */
      const midY = Math.max(hasTop ? 130 + R + 24 : HR + 8, span / 2 + DR + 4);
      const topY = midY - 130;
      const botY = midY + 138;
      const H = Math.max(has(v.water) ? botY + R + 24 : midY + HR + 8, midY + span / 2 + DR + 4, has(v.g) ? midY + R + 24 : 0);
      const X = { g: 60, pv: 180, home: 300, bus: 395, dev: 450 };
      const pct = (x) => (x / 6.2).toFixed(3);
      const py = (y) => ((y / H) * 100).toFixed(3);
      const col = {};
      for (const [k, d] of Object.entries(KINDS)) col[k] = color(c[`${k}_color`], d.color);
      const on = {
        grid: Math.abs(v.g || 0) > 5, solar: (v.pv || 0) > 5, gas: (v.gas || 0) > 0, water: (v.water || 0) > 0,
        home: v.home === undefined ? true : (v.home || 0) > 5,
      };
      let svg = '';
      let dots = '';
      const line = (d, co, act) => `<path d="${d}" style="stroke:${act ? co : GREY}" stroke-width="2" fill="none" opacity="${act ? 1 : 0.45}"/>`;
      const flow = (path, co, level) => {
        if (!anim) return;
        const dur = DUR[level];
        for (let k = 0; k < 2; k += 1) {
          dots += `<circle r="3.6" style="fill:${co}"><animateMotion dur="${dur}s" begin="-${(k * dur / 2).toFixed(2)}s" repeatCount="indefinite" path="${path}"/></circle>`;
        }
      };
      const left = X.home - HR;
      if (has(v.g)) {
        const p = `M${X.g + R} ${midY} H${left}`;
        svg += line(p, col.grid, on.grid);
        if (v.g > 5) flow(p, col.grid, lvl(v.g));
        else if (v.g < -5) flow(`M${left} ${midY} H${X.g + R}`, col.grid, lvl(-v.g));
      }
      if (has(v.pv)) {
        const p = `M${X.pv} ${topY + R} V${midY - 25} Q${X.pv} ${midY} ${X.pv + 45} ${midY}`;
        svg += line(p, col.solar, on.solar);
        if (on.solar) flow(`${p} H${left}`, col.solar, lvl(v.pv));
      }
      if (has(v.gas)) {
        const end = midY - HR;
        svg += line(`M${X.home} ${topY + R} V${end}`, col.gas, on.gas);
        if (on.gas) flow(`M${X.home} ${topY + R} V${end}`, col.gas, lvl(v.gas));
      }
      if (has(v.water)) {
        const p = `M${X.home} ${botY - R} V${midY + HR}`;
        svg += line(p, col.water, on.water);
        if (on.water) flow(p, col.water, 1);
      }
      /* Ring ums Haus: Anteil Netz / PV */
      const share = this._share(v.g, v.pv);
      const circ = 2 * Math.PI * (HR - 3);
      const arc = (co, from, part) => `<circle cx="${X.home}" cy="${midY}" r="${HR - 3}" fill="none" stroke-width="6" style="stroke:${co}" stroke-dasharray="${(part * circ).toFixed(1)} ${circ.toFixed(1)}" stroke-dashoffset="${(-from * circ).toFixed(1)}" transform="rotate(-90 ${X.home} ${midY})"/>`;
      if (share === null) svg += arc(on.home ? col.home : GREY, 0, 1);
      else svg += arc(col.solar, 0, share / 100) + arc(col.grid, share / 100, 1 - share / 100);
      const n = devs.length;
      const ys = devs.map((_, i) => midY - ((n - 1) * SP) / 2 + i * SP);
      const dcol = devs.map((_, i) => color(c[`device_color_${i + 1}`], PAL[i % PAL.length]));
      devs.forEach((d, i) => {
        const x0 = X.home + HR;
        const x1 = X.dev - DR;
        const mid = (x0 + x1) / 2;
        const p = `M${x0} ${midY} C${mid} ${midY} ${mid} ${ys[i]} ${x1} ${ys[i]}`;
        svg += `<path d="${p}" style="stroke:${dcol[i]}" stroke-width="2" fill="none" opacity="0.75"/>`;
        flow(p, dcol[i], lvl(d.w));
      });
      let nodes = '';
      const node = (o) => `<div class="nd${o.ring ? ' ring' : ''}${o.pos === 'rt' ? ' dev' : ''}"${o.entity ? ` data-e="${esc(o.entity)}"` : ''} style="left:${pct(o.x)}%;top:${py(o.y)}%;width:${((2 * o.r) / 6.2).toFixed(3)}%;--c:${o.color}${o.tint ? `;--vc:${o.color}` : ''}" title="${esc(o.title || o.label)}"><ha-icon icon="${esc(o.icon)}"></ha-icon><span class="v" data-k="${o.key}">${esc(texts[o.key] || '')}</span>${o.today && texts[o.today] ? `<span class="td" data-k="${o.today}" data-e="${esc(o.todayEntity)}" title="heute">${esc(texts[o.today])}</span>` : ''}<span class="lb ${o.pos}">${esc(o.label)}</span></div>`;
      const fixed = (kind, x, y, pos, today, extra) => {
        const d = KINDS[kind];
        const name = c[`${kind}_name`] || d.name;
        return node({
          x, y, pos, today, tint: true, key: d.key, r: kind === 'home' ? HR : R, label: name, icon: c[`${kind}_icon`] || d.icon,
          color: on[kind] ? col[kind] : `color-mix(in srgb, ${col[kind]} 50%, ${GREY})`, entity: c[`${kind}_entity`], todayEntity: c[`${kind}_today_entity`], ...extra,
        });
      };
      if (has(v.g)) nodes += fixed('grid', X.g, midY, 'dn', 'gT');
      if (has(v.pv)) nodes += fixed('solar', X.pv, topY, 'up', 'pvT');
      if (has(v.gas)) nodes += fixed('gas', X.home, topY, 'up', 'gasT', { title: `${c.gas_name || 'Gas'} (geschätzt aus Brennerleistung)` });
      nodes += fixed('home', X.home, midY, 'br', 'homeT', { ring: true, title: share === null ? c.home_name || 'Haus' : `${c.home_name || 'Haus'}: Netz ${100 - share} %, PV ${share} %` });
      if (has(v.water)) nodes += fixed('water', X.home, botY, 'dn', 'waterT');
      devs.forEach((d, i) => {
        const a = d.s.attributes || {};
        const name = (a.friendly_name || d.id).replace(/^Shelly /, '').replace(/ (Leistung|Power)$/, '');
        nodes += node({ x: X.dev, y: ys[i], r: DR, color: dcol[i], icon: iconFor(d.s, name), key: `d${i}`, label: name, pos: 'rt', title: `${name}: ${fmtW(d.w)}`, entity: d.id });
      });
      body.innerHTML = `<div class="fl" style="aspect-ratio:620/${H}"><svg viewBox="0 0 620 ${H}" preserveAspectRatio="none" aria-hidden="true">${svg}<g class="dots">${dots}</g></svg>${nodes}</div>`;
    }
  }

  const LABELS = {
    title: 'Titel', grid_entity: 'Netz (Leistung)', solar_entity: 'PV (Leistung)', home_entity: 'Haus gesamt (Leistung)',
    gas_entity: 'Gas: Brennerleistung (%)', gas_power_kw: 'Gas: Nennleistung der Therme (kW)', water_entity: 'Wasser: Durchfluss',
    grid_today_entity: 'Netz: Tageswert (heute)', solar_today_entity: 'PV: Tageswert (heute)', gas_today_entity: 'Gas: Tageswert (heute)', water_today_entity: 'Wasser: Tageswert (heute)', home_today_entity: 'Haus: Tageswert (heute)',
    device_count: 'Anzahl Verbraucher', min_watt: 'Mindestleistung Verbraucher (W)', device_pattern: 'Verbraucher: Filter (RegEx, leer = alle Leistungssensoren)',
    exclude: 'Verbraucher ausschließen', animated: 'Fluss animieren',
    ...Object.fromEntries(PAL.map((_, i) => [`device_color_${i + 1}`, `Farbe Platz ${i + 1}`])),
  };

  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const DEFAULT_COLORS = Object.fromEntries([
    ...Object.entries(KINDS).map(([k, d]) => [`${k}_color`, rgb(d.color)]),
    ...PAL.map((hex, i) => [`device_color_${i + 1}`, rgb(hex)]),
  ]);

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
        this._form.computeLabel = (s) => LABELS[s.name] || ({ name: 'Name', icon: 'Icon', color: 'Farbe' })[String(s.name).split('_').pop()] || s.name;
        this._form.addEventListener('value-changed', (ev) => {
          ev.stopPropagation();
          const config = { ...this._config, ...ev.detail.value };
          for (const k of Object.keys(config)) if (config[k] === '' || config[k] === undefined || config[k] === null) delete config[k];
          for (const [k, d] of Object.entries(DEFAULT_COLORS)) if (String(config[k]) === String(d)) delete config[k];
          this._config = config;
          this.dispatchEvent(new CustomEvent('config-changed', { detail: { config }, bubbles: true, composed: true }));
        });
        this.append(this._form);
      }
      const ent = { entity: { domain: 'sensor' } };
      this._form.hass = this._hass;
      const e = (name) => ({ name, selector: ent });
      const look = (k) => [
        { name: `${k}_name`, selector: { text: {} } },
        { name: `${k}_icon`, selector: { icon: {} } },
        { name: `${k}_color`, selector: { color_rgb: {} } },
      ];
      const group = (title, schema) => ({ type: 'expandable', name: '', flatten: true, title, schema });
      this._form.schema = [
        { name: 'title', selector: { text: {} } },
        group('Netz', [e('grid_entity'), e('grid_today_entity'), ...look('grid')]),
        group('PV', [e('solar_entity'), e('solar_today_entity'), ...look('solar')]),
        group('Gas', [e('gas_entity'), { name: 'gas_power_kw', selector: { number: { min: 1, max: 100, step: 0.5, mode: 'box' } } }, e('gas_today_entity'), ...look('gas')]),
        group('Wasser', [e('water_entity'), e('water_today_entity'), ...look('water')]),
        group('Haus', [e('home_entity'), e('home_today_entity'), ...look('home')]),
        group('Verbraucher', [
          { name: 'device_count', selector: { number: { min: 3, max: 8, step: 1, mode: 'slider' } } },
          { name: 'min_watt', selector: { number: { min: 0, max: 1000, step: 1, mode: 'box' } } },
          { name: 'device_pattern', selector: { text: {} } },
          { name: 'exclude', selector: { entity: { domain: 'sensor', multiple: true } } },
          ...PAL.map((_, i) => ({ name: `device_color_${i + 1}`, selector: { color_rgb: {} } })),
        ]),
        { name: 'animated', selector: { boolean: {} } },
      ];
      this._form.data = { device_count: 5, min_watt: 5, gas_power_kw: 14, animated: true, ...DEFAULT_COLORS, ...this._config };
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
