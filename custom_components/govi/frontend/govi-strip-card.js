const COLORS = [
  ["Rouge", [255, 0, 0]], ["Orange", [255, 97, 1]], ["Jaune", [255, 200, 0]],
  ["Vert", [0, 255, 0]], ["Cyan", [0, 220, 255]], ["Bleu", [0, 0, 255]],
  ["Violet", [140, 0, 255]], ["Rose", [255, 0, 140]],
];

// LED blanches : température et aperçu
const WHITES = [
  ["Bougie", 2000, "#ff8d0b"], ["Chaud", 2700, "#ffae54"], ["Doux", 3300, "#ffc57d"], ["Neutre", 4000, "#ffd5a1"],
  ["Jour", 5000, "#ffe4cc"], ["Froid", 6500, "#fff9fb"],
];

// Chaque scène est un motif répété le long de la bande.
// [r,g,b] = couleur, nombre = blanc en kelvins, null = zone éteinte.
const SCENES = [
  { name: "Noël", icon: "🎄", level: 100, pattern: [[255, 0, 0], [0, 255, 0]] },
  { name: "Arc-en-ciel", icon: "🌈", level: 100, pattern: [[255, 0, 0], [255, 90, 0], [255, 200, 0],
    [140, 255, 0], [0, 255, 0], [0, 255, 160], [0, 180, 255], [0, 0, 255], [140, 0, 255], [255, 0, 160]] },
  { name: "Coucher de soleil", icon: "🌇", level: 80, pattern: [[255, 30, 0], [255, 60, 0], [255, 100, 0],
    [255, 140, 0], [255, 80, 20], [255, 40, 60], [220, 20, 100], [160, 0, 140], [100, 0, 160], [60, 0, 160]] },
  { name: "Océan", icon: "🌊", level: 80, pattern: [[0, 40, 255], [0, 120, 255], [0, 220, 255], [0, 255, 180], [0, 120, 255]] },
  { name: "Aurore", icon: "🌌", level: 70, pattern: [[0, 255, 90], [0, 255, 180], [0, 160, 255], [90, 0, 255], [0, 255, 130]] },
  { name: "Lecture", icon: "📖", level: 100, pattern: [4000] },
  { name: "Cosy", icon: "🕯️", level: 45, pattern: [2000] },
  { name: "Cinéma", icon: "🎬", level: 20, pattern: [[0, 0, 255], null, null, null, null] },
  { name: "Nuit", icon: "🌙", level: 5, pattern: [2000, null] },
];

class GoviStripCard extends HTMLElement {
  setConfig(config) {
    if (!config.entity) throw new Error("entity manquant (la lumière de la bande)");
    this._config = { zones: 10, title: "Ruban LED", ...config };
    this._selected = new Set();
    this.attachShadow({ mode: "open" });
    this._build();
  }

  getCardSize() { return 5; }

  set hass(hass) {
    this._hass = hass;
    this._update();
  }

  _id(n) { return `${this._config.entity}_zone_${String(n).padStart(2, "0")}`; }

  _all() { return Array.from({ length: this._config.zones }, (_, i) => i + 1); }

  _build() {
    this.shadowRoot.innerHTML = `
      <style>
        ha-card { padding: 16px; }
        h2 { margin: 0 0 4px; font-size: 18px; font-weight: 500; }
        .hint { color: var(--secondary-text-color); font-size: 13px; margin-bottom: 12px; }
        .strip { display: flex; gap: 3px; padding: 6px; border-radius: 14px; background: #0b0b0d; }
        .seg { flex: 1; min-width: 0; height: 72px; padding: 0 0 6px; border: 2px solid transparent;
          border-radius: 8px; cursor: pointer; display: flex; align-items: flex-end;
          justify-content: center; font: 600 12px sans-serif; color: #fff;
          text-shadow: 0 1px 3px #000; transition: background .2s, box-shadow .2s, transform .1s; }
        .seg.sel { border-color: #fff; transform: translateY(-4px); }
        .scenes { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr));
          gap: 8px; margin-top: 14px; }
        .scene { border: 0; border-radius: 12px; min-height: 64px; cursor: pointer; color: #fff;
          font: 600 13px sans-serif; text-shadow: 0 1px 4px #000; }
        .scene span { display: block; font-size: 22px; margin-bottom: 2px; }
        .row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; align-items: center; }
        button.btn { flex: 1; min-height: 40px; border: 0; border-radius: 10px; cursor: pointer;
          font: inherit; background: var(--secondary-background-color); color: var(--primary-text-color); }
        .sw { width: 36px; height: 36px; border-radius: 50%; cursor: pointer;
          border: 2px solid var(--divider-color); }
        button.white { color: #222; font-weight: 600; }
        input[type=color] { width: 40px; height: 40px; border: 0; padding: 0; background: none; cursor: pointer; }
        input[type=range] { flex: 1; accent-color: var(--primary-color); }
        .label { width: 70px; }
        .value { width: 44px; text-align: right; }
      </style>
      <ha-card>
        <h2></h2>
        <div class="hint"></div>
        <div class="strip"></div>
        <div class="scenes"></div>
        <div class="row">
          <button class="btn" data-pick="all">Tout</button>
          <button class="btn" data-pick="odd">1 sur 2</button>
          <button class="btn" data-pick="left">1re moitié</button>
          <button class="btn" data-pick="right">2e moitié</button>
          <button class="btn" data-pick="none">Aucun</button>
        </div>
        <div class="row colors"></div>
        <div class="row whites"><span>Blanc</span></div>
        <div class="row">
          <span class="label">Générale</span>
          <input type="range" class="master" min="1" max="100" value="100">
          <span class="value master-value">100 %</span>
        </div>
        <div class="row">
          <span class="label">Zones</span>
          <input type="range" class="zones" min="1" max="100" value="100">
          <span class="value zones-value">100 %</span>
        </div>
        <div class="row">
          <button class="btn" data-power="on">Allumer</button>
          <button class="btn" data-power="off">Éteindre</button>
        </div>
      </ha-card>`;
    const root = this.shadowRoot;
    root.querySelector("h2").textContent = this._config.title;
    const strip = root.querySelector(".strip");
    this._segments = this._all().map((n) => {
      const seg = document.createElement("button");
      seg.className = "seg";
      seg.textContent = n;
      seg.title = `Zone ${n}`;
      seg.onclick = () => {
        this._selected.has(n) ? this._selected.delete(n) : this._selected.add(n);
        this._update();
      };
      strip.appendChild(seg);
      return seg;
    });
    const scenes = root.querySelector(".scenes");
    SCENES.forEach((scene) => {
      const button = document.createElement("button");
      button.className = "scene";
      const stops = scene.pattern.map((v) =>
        v === null ? "#111" : typeof v === "number" ? WHITES.find((w) => w[1] === v)[2] : `rgb(${v})`);
      button.style.background = `linear-gradient(rgba(0,0,0,.25), rgba(0,0,0,.25)), linear-gradient(90deg, ${
        stops.length > 1 ? stops : [stops[0], stops[0]]})`;
      const icon = document.createElement("span");
      icon.textContent = scene.icon;
      button.append(icon, scene.name);
      button.onclick = () => this._scene(scene);
      scenes.appendChild(button);
    });
    root.querySelectorAll("[data-pick]").forEach((button) => {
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
    const colors = root.querySelector(".colors");
    COLORS.forEach(([name, rgb]) => {
      const swatch = document.createElement("button");
      swatch.className = "sw";
      swatch.title = name;
      swatch.style.background = `rgb(${rgb})`;
      swatch.onclick = () => this._call("turn_on", { rgb_color: rgb });
      colors.appendChild(swatch);
    });
    const whites = root.querySelector(".whites");
    WHITES.forEach(([name, kelvin, preview]) => {
      const button = document.createElement("button");
      button.className = "btn white";
      button.textContent = name;
      button.title = `${kelvin} K`;
      button.style.background = preview;
      button.onclick = () => this._call("turn_on", { color_temp_kelvin: kelvin });
      whites.appendChild(button);
    });
    const picker = document.createElement("input");
    picker.type = "color";
    picker.title = "Autre couleur";
    picker.onchange = () => this._call("turn_on", {
      rgb_color: [1, 3, 5].map((i) => parseInt(picker.value.slice(i, i + 2), 16)),
    });
    colors.appendChild(picker);
    const range = root.querySelector("input.zones");
    range.oninput = () => { root.querySelector(".zones-value").textContent = `${range.value} %`; };
    range.onchange = () => this._call("turn_on", { brightness_pct: Number(range.value) });
    const master = root.querySelector("input.master");
    master.oninput = () => { root.querySelector(".master-value").textContent = `${master.value} %`; };
    master.onchange = () => this._hass.callService("light", "turn_on", {
      entity_id: this._config.entity, brightness_pct: Number(master.value),
    });
    root.querySelectorAll("[data-power]").forEach((button) => {
      button.onclick = () => this._call(`turn_${button.dataset.power}`);
    });
  }

  // Sans sélection, la commande s'applique à toute la bande.
  _targets() { return this._selected.size ? [...this._selected] : this._all(); }

  _call(service, data = {}) {
    this._hass.callService("light", service, {
      entity_id: this._targets().map((n) => this._id(n)), ...data,
    });
  }

  // Une scène s'applique toujours à toute la bande.
  _scene(scene) {
    const groups = new Map();
    this._all().forEach((n) => {
      const value = scene.pattern[(n - 1) % scene.pattern.length];
      const key = JSON.stringify(value);
      if (!groups.has(key)) groups.set(key, { value, ids: [] });
      groups.get(key).ids.push(this._id(n));
    });
    groups.forEach(({ value, ids }) => {
      if (value === null) {
        this._hass.callService("light", "turn_off", { entity_id: ids });
        return;
      }
      const colour = typeof value === "number" ? { color_temp_kelvin: value } : { rgb_color: value };
      this._hass.callService("light", "turn_on", { entity_id: ids, brightness_pct: scene.level, ...colour });
    });
  }

  _update() {
    if (!this._hass) return;
    this._segments.forEach((seg, i) => {
      const state = this._hass.states[this._id(i + 1)];
      const on = state?.state === "on";
      const rgb = state?.attributes.rgb_color ?? [255, 255, 255];
      const level = (state?.attributes.brightness ?? 255) / 255;
      seg.style.background = on ? `rgb(${rgb.map((c) => Math.round(c * (0.3 + 0.7 * level)))})` : "#222";
      seg.style.boxShadow = on ? `0 0 14px rgba(${rgb},${0.7 * level})` : "none";
      seg.classList.toggle("sel", this._selected.has(i + 1));
      seg.setAttribute("aria-pressed", this._selected.has(i + 1));
    });
    // Valeur connue de HA seulement : la bande ne renvoie rien à Govi.
    const level = this._hass.states[this._config.entity]?.attributes.brightness;
    const master = this.shadowRoot.querySelector("input.master");
    if (level && this.shadowRoot.activeElement !== master) {
      master.value = Math.max(1, Math.round(level / 2.55));
      this.shadowRoot.querySelector(".master-value").textContent = `${master.value} %`;
    }
    this.shadowRoot.querySelector(".hint").textContent = this._selected.size
      ? `Zones choisies : ${[...this._selected].sort((a, b) => a - b).join(", ")}`
      : "Touche des zones pour les choisir. Sans choix, tout est commandé.";
  }
}

customElements.define("govi-strip-card", GoviStripCard);
window.customCards = window.customCards || [];
window.customCards.push({ type: "govi-strip-card", name: "Govi - bande LED", description: "Commande visuelle zone par zone" });
