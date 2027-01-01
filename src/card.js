import { qrcode } from './qrcode.js';
import {
  readFeeds,
  readLive,
  liveUrl,
  collect,
  region,
  tops,
  readMorning,
  isMorning,
  headlines,
  ago,
  two,
  remember,
  isNew,
} from './logic.js';
import { ALERT_OFF, ALERT_PLACES, startAlert } from './alert.js';

const VERSION = '0.6.2';
const DESIGN_W = 1280;
const DESIGN_H = 1024;
const CLOSE_AFTER = 90000; // Meldung schließt sich von selbst, das Panel hängt im Flur

const STORE = 'ha-news-card';
const YT = 'https://www.youtube.com';
const HOLD_FOR = 60000; // nach dem Blättern von Hand bleibt die Kachel so lange stehen
const SWIPE = 20; // so viele Pixel zur Seite gelten als Wischen, weniger als Tippen
const NOTE_FOR = 8000; // so lange steht „Nichts Neues“ im Knopf
let checked = 0; // letzter gelungener Abruf; gilt für alle Karten der Seite, auch nach dem Wechsel der Ansicht

const P = {
  again: '<path d="M20 11a8 8 0 0 0-14.3-4L3.5 9.5M4 13a8 8 0 0 0 14.3 4l2.2-2.5"/><path d="M3.5 4.5v5h5M20.5 19.5v-5h-5"/>',
  news: '<path d="M4 5h13v13a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v9a2 2 0 0 1-2 2"/><path d="M7.5 9h6M7.5 12.5h6M7.5 16h4"/>',
  way: '<path d="M8 3 5 21M16 3l3 18M12 4v3M12 11v3M12 18v3"/>',
  photo: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.6"/><path d="m4 17 5-4 3 2.5 4-4.5 4 4"/>',
  live: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="m8 2.5 4 4 4-4M10.5 11v5l4-2.5z"/>',
  loud: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
  mute: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>',
  prev: '<path d="m14.5 6-6 6 6 6"/>',
  next: '<path d="m9.5 6 6 6-6 6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
};
const ic = (name) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[name]}</svg>`;
const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** QR-Code als SVG mit weißem Rand, damit ihn die Kamera auch im dunklen Design erkennt. */
function qr(text) {
  try {
    const q = qrcode(0, 'L');
    q.addData(text);
    q.make();
    const n = q.getModuleCount();
    let d = '';
    for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    return `<svg class="qr" viewBox="-4 -4 ${n + 8} ${n + 8}" shape-rendering="crispEdges" role="img" aria-label="QR-Code zum Artikel"><path fill="#fff" d="M-4-4h${n + 8}v${n + 8}h-${n + 8}z"/><path fill="#000" d="${d}"/></svg>`;
  } catch (e) {
    return ''; // Adresse zu lang für einen QR-Code
  }
}

const STYLE = `
:host{display:block;position:relative;overflow:hidden;box-sizing:border-box;font-family:Inter,Roboto,system-ui,sans-serif;background:var(--bg);
  --bg:#F2F4F6;--card:#FFFFFF;--inner:#EEF1F4;--line:#D9DFE5;--text:#16202A;--muted:#55626E;--border:#B5C0CA;--accent:#F2B544}
:host([data-theme="dark"]){--bg:#0F1418;--card:#182028;--inner:#1F2933;--line:#26313B;--text:#E8EEF2;--muted:#9AA8B4;--border:#33414D}
*{box-sizing:border-box;margin:0}
.stage{position:absolute;left:0;top:0;width:${DESIGN_W}px;height:${DESIGN_H}px;transform-origin:0 0;padding:16px;display:grid;gap:12px;
  grid-template-columns:978px 258px;grid-template-rows:96px 272px 600px;background:var(--bg);color:var(--text);font-size:15px;line-height:1.35}
.flat{display:contents}
.stage.noway{grid-template-rows:96px 884px}
.stage.am{grid-template-rows:96px 437px 200px 223px}
.stage.am.noway{grid-template-rows:96px 437px 435px}
.c{background:var(--card);border-radius:12px;padding:18px 20px;display:flex;flex-direction:column;min-width:0;min-height:0;overflow:hidden}
svg.i{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}
button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;border:0;background:none;padding:0;text-align:left;min-width:0;min-height:0}
button:focus-visible{outline:3px solid var(--text);outline-offset:2px}
.num{font-variant-numeric:tabular-nums}

.head{grid-column:1/3;flex-direction:row;align-items:center;gap:12px;padding:14px 22px}
.head .ico{width:52px;height:52px;border-radius:12px;background:var(--inner);display:grid;place-items:center;flex:none}
.head .ico svg{width:30px;height:30px}
.head .t{flex:1;min-width:0;line-height:1.3}
.head .t b{font-size:26px;font-weight:700;display:block}
.head .t span{font-size:15px;font-weight:600;display:block;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.again{height:46px;padding:0 16px 0 12px;border:1px solid var(--border);border-radius:10px;font-size:15px;font-weight:600;display:flex;align-items:center;gap:10px;flex:none;margin-right:10px}
.again.on svg{animation:spin 1s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.again.on svg{animation:none;opacity:.5}}
.tv{height:46px;padding:0 16px 0 12px;border:1px solid var(--border);border-radius:10px;font-size:15px;font-weight:600;display:flex;align-items:center;gap:9px;flex:none}
.tv.on{background:var(--text);border-color:var(--text);color:var(--card)}
.head .clock{text-align:right;flex:none;line-height:1.3}
.head .clock b{font-size:34px;font-weight:700;display:block;line-height:1}
.head .clock span{font-size:13px;color:var(--muted)}

h3{font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:var(--muted);display:flex;align-items:center;gap:9px;margin-bottom:14px;flex:none}
h3 i{width:26px;height:26px;border-radius:8px;background:var(--accent);color:#16202A;display:grid;place-items:center}
h3 i svg{width:17px;height:17px;stroke-width:2.2}
.src{font-size:13px;color:var(--muted);margin-top:auto;padding-top:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:none}
.src em{font-style:normal;font-weight:700;border:1px solid var(--border);border-radius:5px;padding:0 5px;margin-left:6px}
.src strong{font-weight:700;background:var(--text);color:var(--card);border-radius:5px;padding:1px 6px;margin-right:7px}
.h,.p{display:-webkit-box;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:break-word;flex:none}
.h{font-weight:700;-webkit-line-clamp:var(--n,2)}
.p{color:var(--muted);-webkit-line-clamp:var(--n,2)}

.way{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:12px;flex:1;min-height:0}
.w{background:var(--inner);border-radius:10px;padding:14px 16px;display:flex;flex-direction:column}
.w .h{font-size:19px;line-height:1.25;--n:3}.w .p{margin-top:6px;--n:3}
.reg,.day{grid-template-rows:minmax(0,1fr)}
.reg{display:grid;grid-template-columns:430px minmax(0,1fr);gap:26px;flex:1;min-height:0}
.lead{display:flex;flex-direction:column}
.ph{border-radius:10px;background:var(--inner);display:grid;place-items:center;color:var(--muted);overflow:hidden;flex:none;width:100%}
.ph svg{width:44px;height:44px}
.ph img{width:100%;height:100%;object-fit:cover;object-position:50% 30%;display:block}
.lead .ph{height:262px}.noway .lead .ph{height:430px}
.lead .h{font-size:26px;line-height:1.2;margin-top:16px;--n:4}.lead .p{font-size:16px;margin-top:10px;--n:3}
.noway .lead .p{--n:7}
.reg.live{grid-template-columns:560px minmax(0,1fr);gap:24px}
.watch{display:flex;flex-direction:column;min-width:0;min-height:0}
.slot{height:315px;border-radius:10px;background:#000;flex:none}
.bar{display:flex;gap:10px;margin:10px 0 14px;flex:none}
.live .lead .h{font-size:22px;margin-top:0;--n:2}.live .lead .p{margin-top:6px;--n:1}
.live .lead{flex:1;min-height:0;width:100%}
.noway .live .lead .h{font-size:28px;--n:4}.noway .live .lead .p{margin-top:10px;--n:7}
.live .n .h{font-size:17px;--n:3}.live .n .p{display:none}
.player{position:absolute;border:0;border-radius:10px;background:#000}
.day{display:grid;grid-template-columns:minmax(0,1fr) 560px;gap:24px;flex:1;min-height:0}
.day .n{flex-direction:row;gap:12px;align-items:flex-start;padding:5px 0}
.day .n:first-child{padding-top:0}
.day .n>b{font-size:22px;line-height:1.1;width:18px;flex:none;color:var(--muted)}
.day .n>span{min-width:0;display:flex;flex-direction:column}
.day .n .h{font-size:17px;line-height:1.25;--n:2}.day .n .p{display:none}.day .n .src{margin:0;padding-top:4px}
.poster{flex:1;background:var(--inner);border-radius:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center;position:relative;overflow:hidden}
.poster svg{width:84px;height:84px;padding:20px;border-radius:50%;background:var(--text);color:var(--card);fill:currentColor}
.poster b{font-size:24px}.poster span{color:var(--muted);font-size:15px}
.day .ph{flex:1}
.day .bar{margin-bottom:0}
.am .w{padding:12px 14px}.am .w .h{font-size:17px;--n:2}.am .w .p{--n:1;font-size:14px;margin-top:4px}
.two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:minmax(max-content,1fr);gap:0 26px;flex:1;min-height:0}
.two .n{padding:8px 0}.two .n:nth-child(-n+2){border:0;padding-top:0}
.two .n .h{font-size:17px;--n:2}.two .n .p{display:none}
.am.noway .two .n .h{font-size:18px}.am.noway .two .n .p{display:-webkit-box;--n:1}
h3 .pager{margin:-14px -14px -14px auto;display:flex;align-items:center}
h3 .dots{display:flex;gap:5px;margin:0 -8px;padding:18px 0;cursor:pointer}
.dots u{width:7px;height:7px;border-radius:50%;background:var(--border)}.dots u.on{background:var(--text)}
.list{display:grid;grid-auto-rows:minmax(max-content,1fr);min-height:0}
.n{display:flex;flex-direction:column;padding:7px 0;border-top:1px solid var(--line);width:100%}
.n:first-child{border:0;padding-top:0}
.n .h{font-size:18px;line-height:1.28}.n .p{margin-top:4px;font-size:14.5px;--n:2}.n .src{padding-top:5px}
.noway .n .p{--n:1}
.side{grid-column:2;grid-row:2/-1;display:grid;grid-auto-rows:minmax(0,1fr);gap:12px;min-height:0}
.side button{display:flex;flex-direction:column;flex:1}
.side .go{flex:none;width:44px;height:44px;align-items:center;justify-content:center;color:var(--muted)}.go .i{width:20px;height:20px}
.side .c{touch-action:pan-y}
.side .ph{height:122px;margin-bottom:12px}
.side .h{font-size:19px;line-height:1.25;--n:5}.side .p{margin-top:8px;font-size:14px;--n:3}
.empty{flex:1;display:grid;place-items:center;text-align:center;color:var(--muted);padding:12px}

.veil{position:absolute;inset:0;background:rgba(15,20,24,.55);display:grid;place-items:center}
.sheet{width:880px;max-height:900px;background:var(--card);border-radius:12px;padding:28px 32px;display:flex;flex-direction:column;overflow:hidden}
.sheet .ph{height:360px;margin-bottom:22px}
.sheet h2{font-size:34px;line-height:1.2;text-wrap:balance}
.sheet p{font-size:21px;line-height:1.45;margin-top:14px;overflow-y:auto}
.sheet:has(.qr) .ph{height:300px}
.sheet .q{display:flex;gap:26px;align-items:flex-start;margin-top:14px;min-height:0}
.sheet .q p{flex:1;margin:0;max-height:300px}
.more{flex:none;width:230px;margin-left:auto;text-align:center;font-size:15px;font-weight:600}
.qr{width:230px;height:230px;border-radius:10px;display:block;margin-bottom:8px}
.sheet .f{display:flex;align-items:center;gap:16px;margin-top:22px}
.sheet .src{font-size:16px;margin:0;padding:0;flex:1}
.x{height:52px;padding:0 20px 0 14px;border:1px solid var(--border);border-radius:10px;font-size:17px;font-weight:700;display:flex;align-items:center;gap:8px}
`;

class HaNewsCard extends HTMLElement {
  setConfig(config) {
    const c = { theme: 'light', title: 'Nachrichten', region_title: 'Region', national_title: 'Deutschland', world_title: 'Welt', way_title: 'Für unterwegs', near: [], way_words: [], hide: [], quiet: true, refresh: 10, live_minutes: 120, sound: true, rotate: 25, way_hours: 24, far: [], morning: '06:00-09:00', morning_title: 'Das Wichtigste', brief_title: 'Tagesschau in 100 Sekunden', brief_button: '100 Sekunden', ...(config || {}) };
    this._alert = c.alert !== false;
    this._warnFor = JSON.stringify({ places: [].concat(c.alert_places || []), persons: Array.isArray(c.alert_persons) ? c.alert_persons : null });
    this._pages = []; // je Kachel rechts: welche Meldung gerade dran ist
    this._region = readFeeds(c.region, 'region');
    this._side = [
      { title: c.national_title, feeds: readFeeds(c.national, 'national') },
      { title: c.world_title, feeds: readFeeds(c.world, 'world') },
    ].filter((s) => s.feeds.length);
    if (!this._region.length) throw new Error('ha-news-card: Unter "region" mindestens einen Feed eintragen (entity: sensor.…)');
    const every = Number(c.refresh);
    if (!(every >= 0)) throw new Error('ha-news-card: "refresh" ist eine Zahl in Minuten, 0 schaltet das automatische Abrufen ab');
    this._every = every ? Math.max(5, every) * 60000 : 0;
    this._brief = readFeeds(c.brief, 'brief')[0] || null;
    // Das Kurzvideo ist ein Sender wie die anderen, nur kommt es aus einem Feed statt von YouTube.
    this._channels = [...readLive(c.live), ...(this._brief ? [{ name: String(c.brief_button), brief: true }] : [])];
    const pos = (k) => {
      const n = Number(c[k]);
      if (!(n >= 0)) throw new Error(`ha-news-card: "${k}" ist eine Zahl ab 0`);
      return n;
    };
    this._turn = pos('rotate') ? Math.max(5, pos('rotate')) * 1000 : 0;
    this._wayHours = pos('way_hours');
    this._morning = readMorning(c.morning);
    const stop = Number(c.live_minutes);
    if (!(stop >= 0)) throw new Error('ha-news-card: "live_minutes" ist eine Zahl in Minuten, 0 lässt den Livestream ohne Ende laufen');
    this._liveFor = stop * 60000;
    this._watchLive(null);
    this._config = c;
    this._broken = this._broken || new Set();
    this._seen = null;
    this._open = null;
    this._queue();
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._config) return;
    if (this.isConnected && !this._root) this._build();
    const feeds = this._feeds();
    const seen = [!!(hass && hass.themes && hass.themes.darkMode), ...feeds.map((f) => hass && hass.states && hass.states[f.entity])];
    if (!this._seen || seen.some((s, i) => s !== this._seen[i])) {
      this._seen = seen;
      this._queue();
    }
    this._auto();
  }

  _feeds() {
    return [...this._region, ...this._side.flatMap((s) => s.feeds), ...(this._brief ? [this._brief] : [])];
  }

  getCardSize() {
    return 12;
  }

  _now() {
    return new Date();
  }

  connectedCallback() {
    if (this._config && !this._root) this._build();
    clearInterval(this._tick);
    this._tick = setInterval(() => this._onTick(), 1000);
    if (this._root && !this._ro) this._watch();
    // Das Eilband läuft ohne die Karte weiter, deshalb merkt sich das Gerät, ob es aus sein soll.
    try {
      if (this._alert) localStorage.removeItem(ALERT_OFF);
      else localStorage.setItem(ALERT_OFF, '1');
      localStorage.setItem(ALERT_PLACES, this._warnFor);
    } catch (e) { /* kein Speicher: dann bleibt das Band an */ }
    this._heard = this._heard || ((ev) => this._hear(ev));
    window.addEventListener('message', this._heard);
    this._queue();
  }

  disconnectedCallback() {
    clearInterval(this._tick);
    if (this._ro) this._ro.disconnect();
    this._ro = null;
    window.removeEventListener('message', this._heard);
    this._watchLive(null); // beim Wechsel der Ansicht soll nichts im Hintergrund weiterlaufen
  }

  /** Livestream oder Kurzvideo starten (Nummer des Senders) oder mit null beenden. Der Stream startet stumm, er soll nebenher laufen. */
  _watchLive(n) {
    if (this._player) this._player.remove();
    this._player = null;
    this._live = n;
    this._muted = true;
    if (n !== null && this._channels[n].brief) this._playBrief();
    else if (n !== null) {
      const f = document.createElement('iframe');
      f.className = 'player';
      f.title = `${this._channels[n].name} live`;
      f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
      f.allowFullscreen = true;
      // Home Assistant verbietet den Referrer, ohne ihn zeigt YouTube nur „Fehler 153“.
      f.referrerPolicy = 'strict-origin-when-cross-origin';
      f.addEventListener('load', () => this._tell({ event: 'listening', id: 1, channel: 'widget' }));
      f.src = liveUrl(this._channels[n], location.origin, this._config.sound === false);
      this._player = f;
      this._liveEnd = this._liveFor ? this._now().getTime() + this._liveFor : Infinity;
    }
    this._queue();
  }

  /** Neueste Folge aus dem Feed `brief`: { media, t } oder null. */
  _latest() {
    if (!this._brief) return null;
    const got = collect(this._hass && this._hass.states, [this._brief], { quiet: false }).items.filter((i) => i.media);
    return got.sort((a, b) => (b.t || 0) - (a.t || 0) || a.order - b.order)[0] || null;
  }

  _playBrief() {
    const i = this._latest();
    if (!i) {
      this._live = null;
      return;
    }
    const v = document.createElement('video');
    v.className = 'player';
    v.controls = true;
    v.playsInline = true;
    v.src = i.media;
    const mine = (f) => () => this._player === v && f();
    v.addEventListener('ended', mine(() => this._watchLive(null)));
    v.addEventListener('error', mine(() => {
      const now = this._now().getTime();
      this._note = { start: now, text: 'Video lädt nicht', until: now + NOTE_FOR };
      this._watchLive(null);
    }));
    v.addEventListener('volumechange', mine(() => {
      this._muted = v.muted;
      this._queue();
    }));
    this._player = v;
    this._muted = this._config.sound === false;
    v.muted = this._muted;
    this._liveEnd = Infinity;
    // Mit Ton erlaubt der Browser das nur nach einem Antippen, sonst stumm weiter.
    v.play().catch(mine(() => {
      if (v.error) return;
      v.muted = true;
      v.play().catch(() => {});
    }));
  }

  _tell(msg) {
    if (this._player && this._player.contentWindow) this._player.contentWindow.postMessage(JSON.stringify(msg), YT);
  }

  /** YouTube meldet, ob der Ton an ist, auch wenn er im Player selbst umgeschaltet wurde. */
  _hear(ev) {
    if (!this._player || ev.origin !== YT || ev.source !== this._player.contentWindow) return;
    let info;
    try {
      info = JSON.parse(ev.data).info;
    } catch (e) {
      return;
    }
    if (!info || typeof info.muted !== 'boolean' || info.muted === this._muted) return;
    this._muted = info.muted;
    this._queue();
  }

  /** Der Player hängt neben dem neu gezeichneten Teil, sonst würde er jede Minute neu laden. */
  _place() {
    const slot = this._body.querySelector('.slot');
    const f = this._player;
    if (!f || !slot) return;
    f.style.cssText = `left:${slot.offsetLeft}px;top:${slot.offsetTop}px;width:${slot.offsetWidth}px;height:${slot.offsetHeight}px`;
    if (!f.isConnected) this._stage.insertBefore(f, this._over);
  }

  _watch() {
    if (typeof ResizeObserver === 'undefined') return;
    this._ro = new ResizeObserver(() => this._fit());
    this._ro.observe(this);
  }

  _build() {
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    this.style.height = String(this._config.height || 'calc(100vh - var(--header-height, 56px))');
    this.shadowRoot.innerHTML = `<style>${STYLE}</style><div class="stage" id="stage" lang="de"><div id="body" class="flat"></div><div id="side" class="side"></div><div id="over" class="flat"></div></div>`;
    this._root = this.shadowRoot;
    this._stage = this._root.getElementById('stage');
    this._body = this._root.getElementById('body');
    this._right = this._root.getElementById('side');
    this._over = this._root.getElementById('over');
    this._root.addEventListener('click', (ev) => this._onClick(ev));
    // Wischen auf Deutschland und Welt blättert. Auf der Wurzel lauschen, denn die Kachel kann mittendrin neu gezeichnet werden.
    this._root.addEventListener('pointerdown', (ev) => {
      const tile = ev.composedPath().find((n) => n.dataset && n.dataset.side !== undefined);
      this._from = tile && ev.isPrimary ? { k: Number(tile.dataset.side), x: ev.clientX, y: ev.clientY } : null;
    });
    this._root.addEventListener('pointerup', (ev) => {
      const f = this._from;
      this._from = null;
      if (!f || !ev.isPrimary) return;
      const x = ev.clientX - f.x;
      if (Math.abs(x) < SWIPE || Math.abs(x) < 1.5 * Math.abs(ev.clientY - f.y)) return;
      this._swiped = performance.now();
      this._page(f.k, x < 0 ? 1 : -1);
    });
    this._root.addEventListener('pointercancel', () => { this._from = null; });
    this._right.addEventListener('dragstart', (ev) => ev.preventDefault()); // sonst zieht die Maus das Bild statt zu wischen
    this._root.addEventListener('keydown', (ev) => ev.key === 'Escape' && this._show(null));
    // Fehler beim Bild steigen nicht auf, deshalb in der Fangphase lauschen.
    this._root.addEventListener('error', (ev) => {
      if (ev.target.tagName !== 'IMG') return;
      this._broken.add(ev.target.getAttribute('src'));
      this._queue();
    }, true);
    this._watch();
    this._queue();
  }

  /** Die Entwurfsfläche 1280 × 1024 als Ganzes auf die verfügbare Größe skalieren und mittig setzen. */
  _fit() {
    const w = this.clientWidth;
    const h = this.clientHeight;
    if (!w || !h || !this._stage) return;
    const k = Math.min(w / DESIGN_W, h / DESIGN_H);
    this._stage.style.transform = `translate(${Math.max(0, (w - DESIGN_W * k) / 2)}px, ${Math.max(0, (h - DESIGN_H * k) / 2)}px) scale(${k})`;
  }

  _queue() {
    if (this._raf || !this._root) return;
    this._raf = requestAnimationFrame(() => {
      this._raf = null;
      try {
        this._render();
      } catch (e) {
        console.error('ha-news-card:', e);
      }
    });
  }

  _onTick() {
    if (!this._root) return;
    const now = this._now().getTime();
    if (this._open && now > this._until) this._show(null);
    if (this._player && now > this._liveEnd) this._watchLive(null);
    if (this._note) this._status();
    this._auto();
    const minute = Math.floor(now / 60000);
    // Deutschland und Welt wechseln versetzt, damit nicht beide Kacheln zugleich springen.
    const turn = this._turn && !this._open ? Math.floor((now * 2) / this._turn) : this._turned;
    if (minute !== this._minute || turn !== this._turned) {
      this._minute = minute;
      this._turned = turn;
      this._queue();
    }
  }

  /** Beim Öffnen und danach alle `refresh` Minuten abrufen, solange die Karte zu sehen ist. */
  _auto() {
    if (!this._every || !this._root || !this.isConnected || document.hidden) return;
    const now = this._now().getTime();
    if (now - Math.max(checked, this._tried || 0) >= this._every) this._check(false);
  }

  /** Feedparser bitten, die Feeds jetzt zu laden. Home Assistant antwortet erst, wenn das erledigt ist. */
  async _check(byHand) {
    if (this._busy) return;
    const hass = this._hass;
    const ids = this._feeds().map((f) => f.entity).filter((id) => hass && hass.states && hass.states[id]);
    if (!ids.length || typeof hass.callService !== 'function') return;
    const start = this._now().getTime();
    this._busy = true;
    this._tried = start;
    this._note = null;
    this._status();
    let ok = true;
    try {
      await hass.callService('homeassistant', 'update_entity', { entity_id: [...new Set(ids)] });
      checked = this._now().getTime();
      await new Promise((done) => setTimeout(done, 600)); // die neuen Zustände kommen kurz nach der Antwort
    } catch (e) {
      ok = false;
      console.warn('ha-news-card: Abruf fehlgeschlagen', e);
    }
    this._busy = false;
    if (byHand) {
      this._note = { start, ok, until: this._now().getTime() + NOTE_FOR };
    }
    this._queue();
  }

  /** Beschriftung des Knopfs, ohne die Meldungen neu zu zeichnen. */
  _status() {
    const b = this._root && this._root.getElementById('again');
    if (!b) return;
    const now = this._now().getTime();
    if (this._note && now > this._note.until) this._note = null;
    const t = new Date(checked);
    let text = checked ? `Stand ${two(t.getHours())}:${two(t.getMinutes())}` : 'Aktualisieren';
    if (this._busy) text = 'Suche Neues …';
    else if (this._note && this._note.text) text = this._note.text;
    else if (this._note && !this._note.ok) text = 'Abruf fehlgeschlagen';
    else if (this._note) {
      const n = (this._shown || []).filter((i) => isNew(this._mem, i, now, this._note.start)).length;
      text = n ? `${n} ${n === 1 ? 'neue Meldung' : 'neue Meldungen'}` : 'Nichts Neues';
    }
    b.classList.toggle('on', !!this._busy);
    const s = b.querySelector('span');
    if (s.textContent !== text) s.textContent = text;
  }

  _remember(items, now) {
    if (this._mem === undefined) {
      try {
        this._mem = JSON.parse(localStorage.getItem(STORE));
      } catch (e) {
        this._mem = null;
      }
    }
    const next = remember(this._mem, items, now);
    if (next === this._mem) return;
    this._mem = next;
    try {
      localStorage.setItem(STORE, JSON.stringify(next));
    } catch (e) { /* ohne Speicher gelten die Marken nur bis zum Neuladen */ }
  }

  _onClick(ev) {
    if (performance.now() - (this._swiped || -1000) < 400) return; // der Klick am Ende eines Wischens öffnet nichts
    const path = ev.composedPath();
    const go = path.find((n) => n.dataset && n.dataset.go);
    if (go) {
      const [k, step] = go.dataset.go.split(',').map(Number);
      this._page(k, step);
      return;
    }
    if (path.some((n) => n.id === 'again')) {
      this._check(true);
      return;
    }
    const tv = path.find((n) => n.dataset && n.dataset.tv !== undefined);
    if (tv) {
      const n = Number(tv.dataset.tv);
      this._watchLive(n === this._live ? null : n);
      return;
    }
    if (path.some((n) => n.id === 'sound')) {
      this._muted = !this._muted;
      if (this._player instanceof HTMLVideoElement) this._player.muted = this._muted;
      else this._tell({ event: 'command', func: this._muted ? 'mute' : 'unMute', args: [] });
      this._queue();
      return;
    }
    const b = path.find((n) => n.dataset && n.dataset.i !== undefined);
    if (b) {
      this._show(this._items[Number(b.dataset.i)] || null);
    } else if (this._open && (path.some((n) => n.id === 'close') || !path.some((n) => n.id === 'sheet'))) {
      this._show(null);
    }
  }

  /** Kachel k (Deutschland, Welt) von Hand weiter- oder zurückblättern. */
  _page(k, step) {
    const p = this._pages[k];
    if (!p || p.n < 2) return;
    p.at += step;
    p.hold = this._now().getTime() + HOLD_FOR;
    this._flip = { k, step };
    this._queue();
  }

  _show(item) {
    if (!item && !this._open) return;
    this._open = item;
    this._until = this._now().getTime() + CLOSE_AFTER;
    this._queue();
  }

  _photo(i, always) {
    const ok = i.image && !this._broken.has(i.image);
    if (!ok && !always) return '';
    return `<div class="ph">${ok ? `<img src="${esc(i.image)}" alt="" referrerpolicy="no-referrer">` : ic('photo')}</div>`;
  }

  _src(i, now) {
    return `<div class="src">${isNew(this._mem, i, now) ? '<strong>Neu</strong>' : ''}${esc([i.source, ago(i.t, now)].filter(Boolean).join(', '))}${i.paid ? `<em>${esc(i.paid)}</em>` : ''}</div>`;
  }

  _item(i, cls, photo, now) {
    const n = this._items.push(i) - 1;
    return `<button class="${cls}" data-i="${n}">${photo}<span class="h">${esc(i.title)}</span>${i.text ? `<span class="p">${esc(i.text)}</span>` : ''}${this._src(i, now)}</button>`;
  }

  /** Lange Texte kürzen, bis alles Platz hat: zuerst beim höchsten Eintrag den Anreißer, dann die Überschrift. Die Quelle bleibt immer stehen. */
  _trim() {
    const lines = (e) => Math.round(e.offsetHeight / parseFloat(getComputedStyle(e).lineHeight));
    for (const box of this._stage.querySelectorAll('.list,.two,.w,.lead,.side button[data-i]')) {
      const items = box.matches('button') ? [box] : [...box.children];
      for (let guard = 60; guard && box.scrollHeight > box.clientHeight + 1; guard--) {
        const texts = (sel, min) => items.map((e) => e.querySelector(sel)).filter((e) => e && lines(e) > min);
        const size = (e) => [...e.closest('button').querySelectorAll('.h,.p')].reduce((sum, x) => sum + x.offsetHeight, 0);
        const from = texts('.p', 0).length ? texts('.p', 0) : texts('.h', 1);
        if (!from.length) break;
        const e = from.reduce((a, b) => (size(b) >= size(a) ? b : a));
        const n = lines(e) - 1;
        if (n) e.style.setProperty('--n', n);
        else e.style.display = 'none';
      }
    }
  }

  _render() {
    const c = this._config;
    const d = this._now();
    const now = d.getTime();
    const states = this._hass && this._hass.states;
    const dark = c.theme === 'dark' || (c.theme === 'auto' && !!(this._hass && this._hass.themes && this._hass.themes.darkMode));
    this.dataset.theme = dark ? 'dark' : 'light';
    const opts = { hide: [].concat(c.hide), quiet: c.quiet !== false };

    const reg = collect(states, this._region, opts);
    const am = isMorning(this._morning, d);
    const r = region(reg.items, { now, near: [].concat(c.near), far: [].concat(c.far), way: [].concat(c.way_words), wayHours: this._wayHours, count: am ? 10 : 8 });
    const taken = [];
    const side = this._side.map((s) => {
      const got = collect(states, s.feeds, opts);
      const best = tops(got.items, { now, not: taken });
      taken.push(...best);
      return { ...s, down: got.down, items: got.items, best };
    });
    const rest = [r.lead, ...r.list].filter(Boolean);
    const five = am ? headlines(rest, side.map((s) => s.best)) : [];
    for (const [k, s] of side.entries()) {
      // Was morgens schon unter „Das Wichtigste“ steht, braucht die Kachel nicht noch einmal.
      const left = s.best.filter((i) => !five.includes(i));
      s.show = left.length ? left : s.best;
      const n = s.show.length;
      // Weiter geht es im Takt von der Meldung, die gerade zu sehen ist, auch nach dem Blättern von Hand.
      const p = this._pages[k] || (this._pages[k] = { at: 0 });
      const beat = this._turn && this._turned !== undefined ? Math.floor((this._turned + k) / 2) : null;
      if (p.beat !== undefined && p.beat !== null && beat !== p.beat && !(p.hold > now)) p.at += 1;
      p.beat = beat;
      p.n = n;
      p.at = n ? ((p.at % n) + n) % n : 0;
      s.at = p.at;
      s.item = s.show[s.at] || null;
    }
    this._remember([...reg.items, ...side.flatMap((s) => s.items)], now);
    const clip = this._latest();
    const noClip = this._brief && !clip ? [this._brief.name || String(c.brief_title)] : [];
    const down = [...new Set([...reg.down, ...side.flatMap((s) => s.down), ...noClip])];
    const count = r.road.length + (r.lead ? 1 : 0) + r.list.length;
    const line = down.length
      ? `Kein Empfang: ${down.join(', ')}`
      : `${count} ${count === 1 ? 'Meldung' : 'Meldungen'} aus der Region${r.road.length ? `, ${r.road.length} für unterwegs` : ''}`;

    this._items = [];
    this._shown = [...r.road, r.lead, ...r.list, ...side.flatMap((s) => s.best)].filter(Boolean);
    const empty = (names) => `<div class="empty">${names.length ? `Kein Empfang von ${esc([...new Set(names)].join(', '))}. Gibt es den Sensor in Home Assistant?` : 'Gerade keine Meldungen.'}</div>`;
    const way = r.road.length ? `<section class="c"><h3><i>${ic('way')}</i>${esc(c.way_title)}</h3><div class="way">${r.road.map((i) => this._item(i, 'w', '', now)).join('')}</div></section>` : '';
    const bar = this._player ? `<div class="bar">${c.sound === false ? '' : `<button class="tv" id="sound">${ic(this._muted ? 'mute' : 'loud')}${this._muted ? 'Ton einschalten' : 'Ton ausschalten'}</button>`}<button class="tv" data-tv="${this._live}">${ic('close')}Beenden</button></div>` : '';
    const live = this._player ? `<div class="reg live"><div class="watch"><div class="slot"></div>${bar}${r.lead ? this._item(r.lead, 'lead', '', now) : empty(reg.down)}</div><div class="list">${r.list.map((i) => this._item(i, 'n', '', now)).join('')}</div></div>` : '';
    const main = live || (r.lead
      ? `<div class="reg">${this._item(r.lead, 'lead', this._photo(r.lead, true), now)}<div class="list">${r.list.map((i) => this._item(i, 'n', '', now)).join('')}</div></div>`
      : empty(reg.down));
    let news = `<section class="c"><h3>${esc(c.region_title)}</h3>${main}</section>`;
    if (am) {
      const n = this._channels.findIndex((s) => s.brief);
      const pic = five.find((i) => i.image && !this._broken.has(i.image));
      const idle = clip && n >= 0
        ? `<button class="poster" data-tv="${n}">${ic('play')}<b>${esc(c.brief_title)}</b><span>${esc(['Antippen zum Abspielen', clip.t ? ago(clip.t, now) : ''].filter(Boolean).join(', '))}</span></button>`
        : this._photo(pic || {}, true);
      const others = rest.filter((i) => !five.includes(i));
      this._items = [];
      const lines = five.map((i, k) => this._item(i, 'n', '', now).replace(/^(<button[^>]*>)([\s\S]*)(<\/button>)$/, `$1<b class="num">${k + 1}</b><span>$2</span>$3`)).join('');
      const first = `<section class="c"><h3>${esc(c.morning_title)}</h3><div class="day"><div class="list">${lines || empty(reg.down)}</div><div class="watch">${this._player ? `<div class="slot"></div>${bar}` : idle}</div></div></section>`;
      const road = r.road.length ? `<section class="c"><h3><i>${ic('way')}</i>${esc(c.way_title)}</h3><div class="way">${r.road.map((i) => this._item(i, 'w', '', now)).join('')}</div></section>` : '';
      news = `${first}${road}<section class="c"><h3>${esc(c.region_title)}</h3>${others.length ? `<div class="two">${others.slice(0, r.road.length ? 4 : 6).map((i) => this._item(i, 'n', '', now)).join('')}</div>` : empty([])}</section>`;
    } else news = `${way}${news}`;
    const go = (s, k, step, text) => `<button class="go" data-go="${k},${step}" aria-label="${esc(s.title)}: ${text} Meldung">${ic(step < 0 ? 'prev' : 'next')}</button>`;
    const right = side.map((s, k) => `<section class="c" data-side="${k}"><h3>${esc(s.title)}${s.show.length > 1 ? `<span class="pager">${go(s, k, -1, 'vorige')}<span class="dots" data-go="${k},1">${s.show.map((x, m) => `<u${m === s.at ? ' class="on"' : ''}></u>`).join('')}</span>${go(s, k, 1, 'nächste')}</span>` : ''}</h3>${s.item ? this._item(s.item, '', this._photo(s.item, false), now) : empty(s.down)}</section>`).join('');
    const o = this._open;
    const code = o && o.link ? qr(o.link) : '';
    const sheet = o ? `<div class="veil"><div class="sheet" id="sheet" role="dialog" aria-modal="true" aria-label="${esc(o.title)}">${this._photo(o, false)}<h2>${esc(o.title)}</h2><div class="q">${o.text ? `<p>${esc(o.text)}</p>` : ''}${code ? `<div class="more">${code}Weiterlesen am Handy</div>` : ''}</div><div class="f">${this._src(o, now)}<button class="x" id="close">${ic('close')}Schließen</button></div></div></div>` : '';

    const html = `
<header class="c head"><div class="ico">${ic('news')}</div><div class="t"><b>${esc(c.title)}</b><span>${esc(line)}</span></div>
${this._channels.map((s, n) => s.brief && !clip ? '' : `<button class="tv${n === this._live ? ' on' : ''}" data-tv="${n}" aria-pressed="${n === this._live}" title="${esc(s.brief ? c.brief_title : `${s.name} live`)} ${n === this._live ? 'beenden' : 'ansehen'}">${ic('live')}${esc(s.name)}</button>`).join('')}
<button class="again" id="again" title="Jetzt nach neuen Meldungen suchen">${ic('again')}<span class="num"></span></button>
<div class="clock"><b class="num">${two(d.getHours())}:${two(d.getMinutes())}</b><span>${esc(d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }))}</span></div></header>
${news}`;
    if (html !== this._html) {
      this._html = html;
      this._stage.className = `stage${r.road.length ? '' : ' noway'}${am ? ' am' : ''}`;
      this._body.innerHTML = html;
    }
    if (right !== this._rightHtml) {
      this._rightHtml = right;
      const had = this._root.activeElement && this._root.activeElement.dataset.go;
      this._right.innerHTML = right;
      if (had) (this._right.querySelector(`[data-go="${had}"]`) || this._stage).focus({ preventScroll: true });
      const f = this._flip;
      const page = f && this._right.querySelector(`[data-side="${f.k}"] > button`);
      if (page && page.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        page.animate([{ transform: `translateX(${f.step * 60}px)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'ease-out' });
      }
    }
    this._flip = null;
    if (sheet !== this._sheet) {
      this._sheet = sheet;
      this._over.innerHTML = sheet;
    }
    this._trim();
    this._place();
    this._status();
    this._fit();
    if (o && this._focused !== o) this._root.getElementById('close').focus({ preventScroll: true });
    this._focused = o;
  }

  static getStubConfig(hass) {
    const found = Object.keys((hass && hass.states) || {}).filter((id) => /^sensor\./.test(id) && Array.isArray(hass.states[id].attributes.entries));
    return { theme: 'auto', region: found.length ? found.slice(0, 1) : ['sensor.news'] };
  }
}

if (!customElements.get('ha-news-card')) {
  customElements.define('ha-news-card', HaNewsCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: 'ha-news-card',
    name: 'ha-news-card',
    description: 'Nachrichten für morgens: Meldungen für unterwegs, die Region mit Aufmacher und je eine Top-Meldung aus Deutschland und der Welt.',
  });
  console.info(`%c ha-news-card ${VERSION} `, 'background:#1E9E7A;color:#fff;border-radius:3px');
  startAlert(window, qr);
}
