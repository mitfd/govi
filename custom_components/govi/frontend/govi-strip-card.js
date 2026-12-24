const SWATCHES = [
  [255, 0, 0], [255, 97, 1], [255, 200, 0], [0, 255, 0],
  [0, 220, 255], [0, 0, 255], [140, 0, 255], [255, 0, 140],
];
const WHITES = [["Bougie", 2000], ["Chaud", 2700], ["Neutre", 4000], ["Froid", 6500]];
const KELVIN_RGB = [
  [2000, [255, 141, 11]], [2700, [255, 174, 84]], [3600, [255, 203, 141]],
  [4000, [255, 213, 161]], [5600, [255, 239, 225]], [6500, [255, 249, 251]],
];

const kelvinToRgb = (k) => {
  for (let i = 1; i < KELVIN_RGB.length; i++) {
    const [low, a] = KELVIN_RGB[i - 1];
    const [high, b] = KELVIN_RGB[i];
    if (k <= high) return a.map((v, j) => Math.round(v + (b[j] - v) * Math.max(0, k - low) / (high - low)));
  }
  return KELVIN_RGB.at(-1)[1];
};

const hueToRgb = (hue) => [5, 3, 1].map((n) => {
  const k = (n + hue / 60) % 6;
  return Math.round(255 * (1 - Math.max(0, Math.min(k, 4 - k, 1))));
});

const PICKS = [
  ["all", "Tout"], ["odd", "1 sur 2"], ["left", "1re moitié"], ["right", "2e moitié"], ["none", "Aucun"],
];

const STYLE = `
  :host { display: block; }
  ha-card { padding: 20px; border-radius: 24px; overflow: hidden; }
  button { font: inherit; color: inherit; border: 0; cursor: pointer; background: none; padding: 0;
    -webkit-tap-highlight-color: transparent; }
  button:focus-visible, input:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
  header { display: flex; align-items: center; gap: 14px; }
  .badge { width: 44px; height: 44px; border-radius: 14px; display: grid; place-items: center;
    background: rgba(var(--glow), .18); color: rgb(var(--glow)); transition: .25s; }
  .titles { flex: 1; min-width: 0; }
  h2 { margin: 0; font-size: 18px; font-weight: 600; letter-spacing: -.01em; }
  .sub { font-size: 13px; color: var(--secondary-text-color); }
  .power { width: 48px; height: 48px; border-radius: 50%; display: grid; place-items: center;
    background: rgba(127,127,127,.14); transition: .2s; }
  .power.on { background: rgb(var(--glow)); color: #111; box-shadow: 0 6px 22px rgba(var(--glow), .45); }
  .stage { margin: 22px 0 14px; padding: 18px 12px 10px; border-radius: 20px;
    background: radial-gradient(120% 90% at 50% 0%, #1c1d24, #0a0a0d);
    box-shadow: inset 0 0 0 1px rgba(255,255,255,.06); touch-action: pan-y; user-select: none; }
  .strip { display: flex; gap: 2px; }
  .seg { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 10px; }
  .led { width: 100%; height: 26px; border-radius: 3px; transition: background .15s, box-shadow .15s, transform .15s;
    background-image: linear-gradient(rgba(255,255,255,.35), rgba(255,255,255,0) 55%); }
  .seg:first-child .led { border-radius: 13px 3px 3px 13px; }
  .seg:last-child .led { border-radius: 3px 13px 13px 3px; }
  .num { width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center;
    font-size: 11px; font-weight: 600; color: #8b8d98; transition: .15s; }
  .seg.sel .num { background: #fff; color: #111; }
  .seg.sel .led { transform: scaleY(1.3); }
  .picks { display: flex; gap: 4px; padding: 4px; border-radius: 14px; background: rgba(127,127,127,.12); }
  .picks button { flex: 1; min-height: 34px; border-radius: 10px; font-size: 12px; font-weight: 500; white-space: nowrap; }
  .picks button:active { background: rgba(127,127,127,.25); }
  .tabs { display: flex; gap: 22px; margin: 20px 0 14px; }
  .tabs button { padding-bottom: 6px; font-weight: 600; color: var(--secondary-text-color);
    border-bottom: 2px solid transparent; }
  .tabs button.active { color: var(--primary-text-color); border-bottom-color: rgb(var(--glow)); }
  .swatches, .whites { display: flex; justify-content: space-between; gap: 8px; margin-top: 14px; }
  .swatches button { width: 30px; height: 30px; border-radius: 50%; box-shadow: inset 0 0 0 1px rgba(255,255,255,.25); }
  .swatches button:active, .whites button:active { transform: scale(.9); }
  .whites button { flex: 1; min-height: 34px; border-radius: 10px; font-size: 12px; font-weight: 600; color: #221a10; }
  [hidden] { display: none !important; }
  input[type=range] { -webkit-appearance: none; appearance: none; width: 100%; height: 30px; margin: 0;
    border-radius: 15px; cursor: pointer; background: var(--track); }
  input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 30px; height: 30px; border-radius: 50%;
    background: #fff; border: 4px solid rgba(0,0,0,.15); background-clip: padding-box; box-shadow: 0 2px 8px rgba(0,0,0,.45); }
  input[type=range]::-moz-range-thumb { width: 22px; height: 22px; border-radius: 50%; background: #fff; border: 0; }
  .hue { --track: linear-gradient(90deg, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00); }
  .temp { --track: linear-gradient(90deg, #ff8d0b, #ffae54, #ffd5a1, #fff9fb); }
  .level { --track: linear-gradient(90deg, rgb(var(--glow)) var(--fill), rgba(127,127,127,.18) var(--fill)); }
  .dim { margin-top: 18px; }
  .dim label { display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 13px;
    color: var(--secondary-text-color); }
  .dim b { color: var(--primary-text-color); font-weight: 600; }
`;

class GoviStripCard extends HTMLElement {
  setConfig(config) {
    if (!config.entity) throw new Error("entity manquant (la lumière de la bande)");
    this._config = { zones: 10, title: "Ruban LED", ...config };
    this._selected = new Set();
    this._local = new Map(); // affichage immédiat en attendant HA
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    this._build();
  }

  getCardSize() { return 7; }

  set hass(hass) {
    this._hass = hass;
    this._update();
  }

  _id(n) { return `${this._config.entity}_zone_${String(n).padStart(2, "0")}`; }
  _all() { return Array.from({ length: this._config.zones }, (_, i) => i + 1); }
  _targets() { return this._selected.size ? [...this._selected] : this._all(); }
  _q(selector) { return this.shadowRoot.querySelector(selector); }

  _zone(n) {
    const local = this._local.get(n);
    if (local && local.until > Date.now()) return local;
    const state = this._hass?.states[this._id(n)];
    return {
      on: state?.state === "on",
      rgb: state?.attributes.rgb_color ?? [255, 255, 255],
      level: state?.attributes.brightness ?? 255,
    };
  }

  _build() {
    this.shadowRoot.innerHTML = `<style>${STYLE}</style>
      <ha-card>
        <header>
          <div class="badge"><ha-icon icon="mdi:led-strip-variant"></ha-icon></div>
          <div class="titles"><h2></h2><div class="sub"></div></div>
          <button class="power" aria-label="Allumer ou éteindre"><ha-icon icon="mdi:power"></ha-icon></button>
        </header>
        <div class="stage"><div class="strip"></div></div>
        <div class="picks">${PICKS.map(([k, t]) => `<button data-pick="${k}">${t}</button>`).join("")}</div>
        <div class="tabs">
          <button data-tab="colour" class="active">Couleur</button>
          <button data-tab="white">Blanc</button>
        </div>
        <div data-panel="colour">
          <input type="range" class="hue" min="0" max="359" value="0" aria-label="Teinte">
          <div class="swatches">${SWATCHES.map((c) =>
            `<button data-rgb="${c}" style="background:rgb(${c})" aria-label="Couleur ${c}"></button>`).join("")}</div>
        </div>
        <div data-panel="white" hidden>
          <input type="range" class="temp" min="2000" max="6500" step="100" value="2700" aria-label="Température du blanc">
          <div class="whites">${WHITES.map(([t, k]) =>
            `<button data-kelvin="${k}" style="background:rgb(${kelvinToRgb(k)})">${t}</button>`).join("")}</div>
        </div>
        <div class="dim"><label>Luminosité des zones<b class="zones-value"></b></label>
          <input type="range" class="level zones" min="1" max="100" value="100" aria-label="Luminosité des zones"></div>
        <div class="dim"><label>Puissance générale<b class="master-value"></b></label>
          <input type="range" class="level master" min="1" max="100" value="100" aria-label="Puissance générale"></div>
      </ha-card>`;
    this._q("h2").textContent = this._config.title;
    const root = this.shadowRoot;
    const each = (selector, fn) => root.querySelectorAll(selector).forEach(fn);

    this._segments = this._all().map((n) => {
      const seg = document.createElement("button");
      seg.className = "seg";
      seg.setAttribute("aria-label", `Zone ${n}`);
      seg.innerHTML = `<span class="led"></span><span class="num">${n}</span>`;
      seg.onclick = () => {
        this._selected.has(n) ? this._selected.delete(n) : this._selected.add(n);
        this._update();
      };
      this._q(".strip").appendChild(seg);
      return seg;
    });

    each("[data-pick]", (button) => {
      button.onclick = () => {
        const half = Math.ceil(this._config.zones / 2);
        const keep = {
          all: () => true, none: () => false, odd: (n) => n % 2 === 1,
          left: (n) => n <= half, right: (n) => n > half,
        }[button.dataset.pick];
        this._selected = new Set(this._all().filter(keep));
        this._update();
      };
    });
    each("[data-tab]", (tab) => {
      tab.onclick = () => {
        each("[data-tab]", (t) => t.classList.toggle("active", t === tab));
        each("[data-panel]", (p) => { p.hidden = p.dataset.panel !== tab.dataset.tab; });
      };
    });
    each("[data-rgb]", (b) => { b.onclick = () => this._colour(b.dataset.rgb.split(",").map(Number)); });
    each("[data-kelvin]", (b) => { b.onclick = () => this._white(Number(b.dataset.kelvin)); });
    this._q(".hue").onchange = (e) => this._colour(hueToRgb(Number(e.target.value)));
    this._q(".temp").onchange = (e) => this._white(Number(e.target.value));

    const zones = this._q(".zones");
    zones.oninput = () => this._fill(zones, ".zones-value");
    zones.onchange = () => {
      const percent = Number(zones.value);
      this._send("turn_on", { brightness_pct: percent }, { on: true, level: percent * 2.55 });
    };
    const master = this._q(".master");
    master.oninput = () => this._fill(master, ".master-value");
    master.onchange = () => this._hass.callService("light", "turn_on", {
      entity_id: this._config.entity, brightness_pct: Number(master.value),
    });

    this._q(".power").onclick = () => {
      const on = this._targets().some((n) => this._zone(n).on);
      this._send(on ? "turn_off" : "turn_on", {}, { on: !on });
    };
  }

  _colour(rgb) { this._send("turn_on", { rgb_color: rgb }, { on: true, rgb }); }
  _white(k) { this._send("turn_on", { color_temp_kelvin: k }, { on: true, rgb: kelvinToRgb(k) }); }

  // Sans sélection, la commande s'applique à toute la bande.
  _send(service, data, shown) {
    const targets = this._targets();
    targets.forEach((n) => this._local.set(n, { ...this._zone(n), ...shown, until: Date.now() + 2500 }));
    this._update();
    this._hass.callService("light", service, { entity_id: targets.map((n) => this._id(n)), ...data });
  }

  _fill(input, label) {
    input.style.setProperty("--fill", `${input.value}%`);
    this._q(label).textContent = `${input.value} %`;
  }

  _update() {
    if (!this._hass) return;
    const lit = [];
    this._segments.forEach((seg, i) => {
      const { on, rgb, level } = this._zone(i + 1);
      const power = level / 255;
      const led = seg.firstElementChild;
      if (on) lit.push({ n: i + 1, rgb, level });
      led.style.backgroundColor = on ? `rgb(${rgb.map((c) => Math.round(c * (0.35 + 0.65 * power)))})` : "#24252c";
      led.style.boxShadow = on ? `0 0 ${8 + 16 * power}px rgba(${rgb},${0.35 + 0.45 * power})` : "none";
      seg.classList.toggle("sel", this._selected.has(i + 1));
      seg.setAttribute("aria-pressed", this._selected.has(i + 1));
    });
    const targets = lit.filter((z) => !this._selected.size || this._selected.has(z.n));
    const glow = targets.length
      ? [0, 1, 2].map((j) => Math.round(targets.reduce((s, z) => s + z.rgb[j], 0) / targets.length))
      : [140, 142, 155];
    this._q("ha-card").style.setProperty("--glow", glow.join(","));
    this._q(".power").classList.toggle("on", targets.length > 0);
    const chosen = [...this._selected].sort((a, b) => a - b);
    this._q(".sub").textContent = chosen.length
      ? `Sélection : ${chosen.join(", ")}`
      : lit.length ? `${lit.length} zones allumées sur ${this._config.zones}` : "Éteint";

    const active = this.shadowRoot.activeElement;
    const zones = this._q(".zones");
    if (active !== zones) {
      if (targets.length) zones.value = Math.round(targets.reduce((s, z) => s + z.level, 0) / targets.length / 2.55);
      this._fill(zones, ".zones-value");
    }
    const master = this._q(".master");
    if (active !== master) {
      const level = this._hass.states[this._config.entity]?.attributes.brightness;
      if (level) master.value = Math.max(1, Math.round(level / 2.55));
      this._fill(master, ".master-value");
    }
  }
}

customElements.define("govi-strip-card", GoviStripCard);
window.customCards = window.customCards || [];
window.customCards.push({ type: "govi-strip-card", name: "Govi - bande LED", description: "Commande visuelle zone par zone" });
