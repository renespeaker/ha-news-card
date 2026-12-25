/* ha-news-card – erzeugt aus src/, nicht von Hand ändern */
(() => {
const HOUR = 3600000;

/** Titel, die mit dem Weg zu tun haben: Brücken, Straßen, Bus und Bahn. */
const WAY = new RegExp(
  [
    'brücke(?!n(?:forum|tag))', 'sperr', 'baustell', 'umleit', 'stadtbahn', 'straßenbahn', 'autobahn', 's-bahn', 'haltestell', 'haltepunkt',
    'fahrplan', 'streik', 'unfall', 'glätte', 'glatteis', 'verkehrschaos', 'verkehrskontroll', 'tempo \\d',
    '(?<!\\p{L})(?:stau(?!see|den|b)|bus(?!ch|iness|se?rl)|bahn|zug(?!\\p{L})|züge(?!\\p{L})|tunnel|linie s?\\d|[ab] ?\\d{1,3}(?!\\p{L}|\\d))',
  ].join('|'),
  'iu',
);

/** Davon das, was heute aufhalten kann; steht vorn. */
const ACUTE = /sperr|baustell|umleit|streik|unfall|glätte|glatteis|verkehrschaos|(?<!\p{L})stau(?!see|den|b)|fällt aus|fallen aus|verspät/iu;

/** Meldungen, die im Flur niemand vor den Kindern lesen möchte. */
const HARSH = /mord(?!en\b|sspaß)|tötung|getötet|totschlag|leiche|sexual|sexuell|vergewalt|missbrauch|kinderporn|messerangriff|messerattacke|erstochen|erschossen|enthauptet|suizid/iu;

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', shy: '', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', ndash: '–', mdash: '—', hellip: '…', bdquo: '„', ldquo: '“', rdquo: '”', euro: '€' };

/** HTML zu einfachem Text. Entitäten erst nach dem Entfernen der Tags auflösen. */
function plain(html) {
  return String(html === null || html === undefined ? '' : html)
    .replace(/<!\[CDATA\[|\]\]>/g, '')
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, k) => {
      if (k[0] !== '#') return k in ENT ? ENT[k] : m;
      const n = /^#x/i.test(k) ? parseInt(k.slice(2), 16) : Number(k.slice(1));
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

/** Zeitpunkt in ms oder null. Versteht ISO mit +0100 (ohne Doppelpunkt) und RSS-Datum. */
function when(s) {
  const t = Date.parse(String(s || '').trim().replace(/([+-]\d\d)(\d\d)$/, (m, a, b, i, all) => (/T/.test(all) ? `${a}:${b}` : m)));
  return Number.isFinite(t) ? t : null;
}

/** Manche Zeitung liefert Bilder mit 4000 Pixeln Breite; so groß zeigt sie kein Panel. */
const slim = (u) => u && u.replace(/([?&]w=)\d{4,}(?=&|$)/, '$11000');

const safeUrl = (u) => (typeof u === 'string' && /^https?:\/\//i.test(u) ? u : null);

/** Ein Eintrag aus dem Attribut "entries" von Feedparser, vereinheitlicht. */
function readEntry(e, source, order = 0) {
  if (!e || typeof e !== 'object') return null;
  let title = plain(e.title);
  const paid = /^\[([^\]]{1,6}\+)\]\s*/.exec(title);
  if (paid) title = title.slice(paid[0].length);
  title = title.replace(/^(?:[A-ZÄÖÜ]{2,7}(?:-[A-ZÄÖÜ]{1,5})?:\s*)+/, '');
  // Google News hängt „ - Quelle“ an den Titel und wiederholt beides als Kurztext.
  const google = /^https:\/\/news\.google\.com\//.test(e.link || '');
  if (google) title = title.replace(/\s+-\s+(?:(?!\s-\s).)+$/, '');
  if (!title) return null;
  const text = google ? '' : plain(e.summary || e.description).replace(/^[^()]{2,60}\(ots\)\s*-\s*/, '').replace(/\s*(?:\.\.\.|…)$/, ' …');
  const image = safeUrl(e.image);
  return {
    title,
    text: text === title ? '' : text,
    paid: paid ? paid[1] : '',
    link: safeUrl(e.link) || '',
    image: image && !/home-assistant\.io\/images\/favicon/.test(image) ? slim(image) : null,
    t: when(e.published || e.updated || e.created),
    source,
    order,
  };
}

/** Vergleichsschlüssel ohne Ziffern, damit von „Update Nr. 11“ und „Nr. 12“ nur das neuere bleibt. */
const key = (s) => s.toLowerCase().replace(/[^\p{L}]+/gu, ' ').trim();
const words = (s) => new Set(key(s).split(' ').filter((w) => w.length > 4));

function similar(a, b) {
  if (key(a) === key(b)) return true;
  const x = words(a);
  const y = words(b);
  const same = [...x].filter((w) => y.has(w)).length;
  return same >= 3 && same / Math.min(x.size, y.size) >= 0.6;
}

/** Doppelte entfernen; bei gleichen Meldungen bleibt die zuerst genannte, außer nur die andere hat einen Kurztext. */
function unique(items) {
  const out = [];
  for (const i of items) {
    const at = out.findIndex((o) => (o.link && o.link === i.link) || similar(o.title, i.title));
    if (at < 0) out.push(i);
    else if (!out[at].text && i.text) out[at] = i;
  }
  return out;
}

const has = (list, s) => list.some((w) => s.toLowerCase().includes(String(w).toLowerCase()));

const isHarsh = (i) => HARSH.test(`${i.title} ${i.text}`);
const isWay = (i, extra = []) => WAY.test(i.title) || has(extra, i.title);

/** Punkte für die Reihenfolge: neu ist gut, Nähe zählt extra, Bezahlartikel etwas weniger. */
function rank(i, near, now) {
  const age = i.t === null ? 48 : Math.max(0, (now - i.t) / HOUR);
  return -age + (has(near, `${i.title} ${i.text}`) ? 14 : 0) - (i.paid ? 5 : 0);
}

/**
 * Regionale Meldungen aufteilen: unterwegs (bis 3), Aufmacher und Liste, zusammen `count`.
 * Eine Quelle füllt höchstens die Hälfte der Liste, solange es andere gibt.
 */
function region(items, { now, near = [], way = [], count = 8, wayMax = 3, wayHours = 72, hours = 96 }) {
  const byNew = (a, b) => (b.t || 0) - (a.t || 0);
  const all = unique([...items].sort(byNew));
  const young = (i, h) => i.t !== null && now - i.t < h * HOUR;
  const road = all.filter((i) => isWay(i, way) && young(i, wayHours))
    .sort((a, b) => ACUTE.test(b.title) - ACUTE.test(a.title)).slice(0, wayMax);
  const left = all.filter((i) => !road.includes(i)).sort((a, b) => rank(b, near, now) - rank(a, near, now));
  const rest = [...left.filter((i) => young(i, hours)), ...left.filter((i) => !young(i, hours))];
  const lead = rest.find((i) => i.image) || rest[0] || null;
  const n = Math.max(0, count - road.length - (lead ? 1 : 0));
  const cap = Math.ceil(n / 2);
  const used = {};
  const pool = rest.filter((i) => i !== lead);
  const list = pool.filter((i) => (used[i.source] = (used[i.source] || 0) + 1) <= cap).slice(0, n);
  for (const i of pool) if (list.length < n && !list.includes(i)) list.push(i);
  return { road, lead, list };
}

/** Top-Meldung: die Reihenfolge des Feeds gilt, weil die Redaktion sie festlegt. */
function top(items, { now, hours = 36 }) {
  const s = [...items].sort((a, b) => a.order - b.order);
  return s.find((i) => i.t !== null && now - i.t < hours * HOUR) || s[0] || null;
}

const two = (n) => String(n).padStart(2, '0');
const DAY = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

/** „vor 12 min“, „heute 07:10“, „gestern 10:54“, „Montag 15:18“ oder „12.12.“ */
function ago(t, now) {
  if (t === null) return '';
  const min = Math.floor((now - t) / 60000);
  if (min < 1) return 'gerade eben';
  if (min < 60) return `vor ${min} min`;
  const d = new Date(t);
  const n = new Date(now);
  const days = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / (24 * HOUR));
  const hm = `${two(d.getHours())}:${two(d.getMinutes())}`;
  if (days === 0) return `heute ${hm}`;
  if (days === 1) return `gestern ${hm}`;
  if (days < 7) return `${DAY[d.getDay()]} ${hm}`;
  return `${d.getDate()}.${d.getMonth() + 1}.`;
}

/** Feeds einer Rubrik: Text, Liste von Texten oder Liste aus { entity, name }. */
function readFeeds(v, where) {
  const list = v === undefined || v === null ? [] : [].concat(v);
  return list.map((f) => {
    const o = typeof f === 'string' ? { entity: f } : f || {};
    if (typeof o.entity !== 'string' || !/^sensor\./.test(o.entity)) throw new Error(`ha-news-card: Unter "${where}" fehlt bei einem Feed "entity: sensor.…"`);
    return { entity: o.entity, name: o.name || '' };
  });
}

/** Alle Meldungen einer Rubrik und die Feeds, die gerade nichts liefern. */
function collect(states, feeds, { hide = [], quiet = true } = {}) {
  const items = [];
  const down = [];
  for (const f of feeds) {
    const s = states && states[f.entity];
    const name = f.name || (s && s.attributes && s.attributes.friendly_name) || f.entity;
    const entries = s && s.attributes && s.attributes.entries;
    if (!Array.isArray(entries) || s.state === 'unavailable') {
      down.push(name);
      continue;
    }
    entries.forEach((e, i) => {
      const x = readEntry(e, name, i);
      if (x && !(quiet && isHarsh(x)) && !has(hide, x.title)) items.push({ ...x, entity: f.entity });
    });
  }
  return { items, down };
}

const DAYS7 = 7 * 24 * HOUR;
const idOf = (i) => i.link || i.title;

/**
 * Merkt sich, wann eine Meldung zum ersten Mal auf diesem Gerät ankam.
 * mem: { feeds: [entity], first: { id: ms } }; negativ heißt „war beim ersten Blick auf den Feed schon da“.
 * Gibt den neuen Stand zurück, oder denselben, wenn nichts dazukam.
 */
function remember(mem, items, now) {
  const old = mem && Array.isArray(mem.feeds) && mem.first && typeof mem.first === 'object' ? mem : { feeds: [], first: {} };
  const here = new Set(items.map(idOf));
  const first = {};
  let changed = old !== mem;
  for (const [id, t] of Object.entries(old.first)) {
    if (here.has(id) || now - Math.abs(t) < DAYS7) first[id] = t;
    else changed = true;
  }
  for (const i of items) {
    const id = idOf(i);
    if (id in first) continue;
    // Bekanntes ohne Marke bekommt die Zeit negativ: So altert es, gilt aber nie als neu.
    first[id] = old.feeds.includes(i.entity) ? now : -now;
    changed = true;
  }
  const feeds = [...new Set([...old.feeds, ...items.map((i) => i.entity)])];
  if (feeds.length !== old.feeds.length) changed = true;
  return changed ? { feeds, first } : mem;
}

/** Neu auf diesem Gerät: seit höchstens einer Stunde. */
const isNew = (mem, i, now, since = now - HOUR) => {
  const t = mem && mem.first ? mem.first[idOf(i)] : 0;
  return t > 0 && t >= since && now - t < HOUR;
};

/** Livesender: YouTube-Kanal (zeigt, was dort gerade live läuft) oder ein festes Video. */
function readLive(list) {
  if (list === undefined || list === null) return [];
  return [].concat(list).map((s) => {
    const { name, channel, video } = s || {};
    const ok = name && (video ? /^[\w-]{11}$/.test(video) : /^UC[\w-]{22}$/.test(channel || ''));
    if (!ok) throw new Error('ha-news-card: Unter "live" braucht jeder Sender "name" und "channel" (YouTube-Kanal-ID, UC…) oder "video" (YouTube-Video-ID)');
    return { name: String(name), channel, video };
  });
}

function liveUrl(s, origin) {
  const q = new URLSearchParams({ autoplay: 1, mute: 1, playsinline: 1, rel: 0, hl: 'de', enablejsapi: 1, origin });
  if (!s.video) q.set('channel', s.channel);
  return `https://www.youtube.com/embed/${s.video || 'live_stream'}?${q}`;
}


const VERSION = '0.3.0';
const DESIGN_W = 1280;
const DESIGN_H = 1024;
const CLOSE_AFTER = 90000; // Meldung schließt sich von selbst, das Panel hängt im Flur

const STORE = 'ha-news-card';
const YT = 'https://www.youtube.com';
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
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
};
const ic = (name) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[name]}</svg>`;
const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const STYLE = `
:host{display:block;position:relative;overflow:hidden;box-sizing:border-box;font-family:Inter,Roboto,system-ui,sans-serif;background:var(--bg);
  --bg:#F2F4F6;--card:#FFFFFF;--inner:#EEF1F4;--line:#D9DFE5;--text:#16202A;--muted:#55626E;--border:#B5C0CA;--accent:#F2B544}
:host([data-theme="dark"]){--bg:#0F1418;--card:#182028;--inner:#1F2933;--line:#26313B;--text:#E8EEF2;--muted:#9AA8B4;--border:#33414D}
*{box-sizing:border-box;margin:0}
.stage{position:absolute;left:0;top:0;width:${DESIGN_W}px;height:${DESIGN_H}px;transform-origin:0 0;padding:16px;display:grid;gap:12px;
  grid-template-columns:978px 258px;grid-template-rows:96px 272px 600px;background:var(--bg);color:var(--text);font-size:15px;line-height:1.35}
.flat{display:contents}
.stage.noway{grid-template-rows:96px 884px}
.c{background:var(--card);border-radius:12px;padding:18px 20px;display:flex;flex-direction:column;min-width:0;min-height:0;overflow:hidden}
svg.i{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}
button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;border:0;background:none;padding:0;text-align:left;min-width:0;min-height:0}
button:focus-visible{outline:3px solid var(--text);outline-offset:2px}
.num{font-variant-numeric:tabular-nums}

.head{grid-column:1/3;flex-direction:row;align-items:center;gap:18px;padding:14px 22px}
.head .ico{width:52px;height:52px;border-radius:12px;background:var(--inner);display:grid;place-items:center;flex:none}
.head .ico svg{width:30px;height:30px}
.head .t{flex:1;min-width:0;line-height:1.3}
.head .t b{font-size:26px;font-weight:700;display:block}
.head .t span{font-size:15px;font-weight:600;display:block;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.again{height:46px;padding:0 16px 0 12px;border:1px solid var(--border);border-radius:10px;font-size:15px;font-weight:600;display:flex;align-items:center;gap:10px;flex:none;margin-right:12px}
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
.list{display:grid;grid-auto-rows:minmax(0,1fr);min-height:0}
.n{display:flex;flex-direction:column;padding:10px 0;border-top:1px solid var(--line);width:100%}
.n:first-child{border:0;padding-top:0}
.n .h{font-size:18px;line-height:1.28}.n .p{margin-top:4px;font-size:14.5px;--n:2}
.noway .n .p{--n:1}
.side{grid-column:2;grid-row:2/-1;display:grid;grid-auto-rows:minmax(0,1fr);gap:12px;min-height:0}
.side button{display:flex;flex-direction:column;flex:1}
.side .ph{height:122px;margin-bottom:12px}
.side .h{font-size:19px;line-height:1.25;--n:5}.side .p{margin-top:8px;font-size:14px;--n:3}
.empty{flex:1;display:grid;place-items:center;text-align:center;color:var(--muted);padding:12px}

.veil{position:absolute;inset:0;background:rgba(15,20,24,.55);display:grid;place-items:center}
.sheet{width:880px;max-height:900px;background:var(--card);border-radius:12px;padding:28px 32px;display:flex;flex-direction:column;overflow:hidden}
.sheet .ph{height:360px;margin-bottom:22px}
.sheet h2{font-size:34px;line-height:1.2;text-wrap:balance}
.sheet p{font-size:21px;line-height:1.45;margin-top:14px;overflow-y:auto}
.sheet .f{display:flex;align-items:center;gap:16px;margin-top:22px}
.sheet .src{font-size:16px;margin:0;padding:0;flex:1}
.x{height:52px;padding:0 20px 0 14px;border:1px solid var(--border);border-radius:10px;font-size:17px;font-weight:700;display:flex;align-items:center;gap:8px}
`;

class HaNewsCard extends HTMLElement {
  setConfig(config) {
    const c = { theme: 'light', title: 'Nachrichten', region_title: 'Region', national_title: 'Deutschland', world_title: 'Welt', way_title: 'Für unterwegs', near: [], way_words: [], hide: [], quiet: true, refresh: 10, live_minutes: 120, ...(config || {}) };
    this._region = readFeeds(c.region, 'region');
    this._side = [
      { title: c.national_title, feeds: readFeeds(c.national, 'national') },
      { title: c.world_title, feeds: readFeeds(c.world, 'world') },
    ].filter((s) => s.feeds.length);
    if (!this._region.length) throw new Error('ha-news-card: Unter "region" mindestens einen Feed eintragen (entity: sensor.…)');
    const every = Number(c.refresh);
    if (!(every >= 0)) throw new Error('ha-news-card: "refresh" ist eine Zahl in Minuten, 0 schaltet das automatische Abrufen ab');
    this._every = every ? Math.max(5, every) * 60000 : 0;
    this._channels = readLive(c.live);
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
    return [...this._region, ...this._side.flatMap((s) => s.feeds)];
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

  /** Livestream starten (Nummer des Senders) oder mit null beenden. Startet stumm, sonst blockt der Browser. */
  _watchLive(n) {
    if (this._player) this._player.remove();
    this._player = null;
    this._live = n;
    this._muted = true;
    if (n !== null) {
      const f = document.createElement('iframe');
      f.className = 'player';
      f.title = `${this._channels[n].name} live`;
      f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
      f.allowFullscreen = true;
      // Home Assistant verbietet den Referrer, ohne ihn zeigt YouTube nur „Fehler 153“.
      f.referrerPolicy = 'strict-origin-when-cross-origin';
      f.addEventListener('load', () => this._tell({ event: 'listening', id: 1, channel: 'widget' }));
      f.src = liveUrl(this._channels[n], location.origin);
      this._player = f;
      this._liveEnd = this._liveFor ? this._now().getTime() + this._liveFor : Infinity;
    }
    this._queue();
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
    this.shadowRoot.innerHTML = `<style>${STYLE}</style><div class="stage" id="stage" lang="de"><div id="body" class="flat"></div><div id="over" class="flat"></div></div>`;
    this._root = this.shadowRoot;
    this._stage = this._root.getElementById('stage');
    this._body = this._root.getElementById('body');
    this._over = this._root.getElementById('over');
    this._root.addEventListener('click', (ev) => this._onClick(ev));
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
    if (minute !== this._minute) {
      this._minute = minute;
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
    const path = ev.composedPath();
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
      this._tell({ event: 'command', func: this._muted ? 'mute' : 'unMute', args: [] });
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

  _render() {
    const c = this._config;
    const d = this._now();
    const now = d.getTime();
    const states = this._hass && this._hass.states;
    const dark = c.theme === 'dark' || (c.theme === 'auto' && !!(this._hass && this._hass.themes && this._hass.themes.darkMode));
    this.dataset.theme = dark ? 'dark' : 'light';
    const opts = { hide: [].concat(c.hide), quiet: c.quiet !== false };

    const reg = collect(states, this._region, opts);
    const r = region(reg.items, { now, near: [].concat(c.near), way: [].concat(c.way_words) });
    const side = this._side.map((s) => {
      const got = collect(states, s.feeds, opts);
      return { ...s, down: got.down, items: got.items, item: top(got.items, { now }) };
    });
    this._remember([...reg.items, ...side.flatMap((s) => s.items)], now);
    const down = [...new Set([...reg.down, ...side.flatMap((s) => s.down)])];
    const count = r.road.length + (r.lead ? 1 : 0) + r.list.length;
    const line = down.length
      ? `Kein Empfang: ${down.join(', ')}`
      : `${count} ${count === 1 ? 'Meldung' : 'Meldungen'} aus der Region${r.road.length ? `, ${r.road.length} davon für unterwegs` : ''}`;

    this._items = [];
    this._shown = [...r.road, r.lead, ...r.list, ...side.map((s) => s.item)].filter(Boolean);
    const empty = (names) => `<div class="empty">${names.length ? `Kein Empfang von ${esc([...new Set(names)].join(', '))}. Gibt es den Sensor in Home Assistant?` : 'Gerade keine Meldungen.'}</div>`;
    const way = r.road.length ? `<section class="c"><h3><i>${ic('way')}</i>${esc(c.way_title)}</h3><div class="way">${r.road.map((i) => this._item(i, 'w', '', now)).join('')}</div></section>` : '';
    const live = this._player ? `<div class="reg live"><div class="watch"><div class="slot"></div><div class="bar"><button class="tv" id="sound">${ic(this._muted ? 'mute' : 'loud')}${this._muted ? 'Ton einschalten' : 'Ton ausschalten'}</button><button class="tv" data-tv="${this._live}">${ic('close')}Beenden</button></div>${r.lead ? this._item(r.lead, 'lead', '', now) : empty(reg.down)}</div><div class="list">${r.list.map((i) => this._item(i, 'n', '', now)).join('')}</div></div>` : '';
    const main = live || (r.lead
      ? `<div class="reg">${this._item(r.lead, 'lead', this._photo(r.lead, true), now)}<div class="list">${r.list.map((i) => this._item(i, 'n', '', now)).join('')}</div></div>`
      : empty(reg.down));
    const right = side.map((s) => `<section class="c"><h3>${esc(s.title)}</h3>${s.item ? this._item(s.item, '', this._photo(s.item, false), now) : empty(s.down)}</section>`).join('');
    const o = this._open;
    const sheet = o ? `<div class="veil"><div class="sheet" id="sheet" role="dialog" aria-modal="true" aria-label="${esc(o.title)}">${this._photo(o, false)}<h2>${esc(o.title)}</h2>${o.text ? `<p>${esc(o.text)}</p>` : ''}<div class="f">${this._src(o, now)}<button class="x" id="close">${ic('close')}Schließen</button></div></div></div>` : '';

    const html = `
<header class="c head"><div class="ico">${ic('news')}</div><div class="t"><b>${esc(c.title)}</b><span>${esc(line)}</span></div>
${this._channels.map((s, n) => `<button class="tv${n === this._live ? ' on' : ''}" data-tv="${n}" aria-pressed="${n === this._live}" title="${esc(s.name)} live ${n === this._live ? 'beenden' : 'ansehen'}">${ic('live')}${esc(s.name)}</button>`).join('')}
<button class="again" id="again" title="Jetzt nach neuen Meldungen suchen">${ic('again')}<span class="num"></span></button>
<div class="clock"><b class="num">${two(d.getHours())}:${two(d.getMinutes())}</b><span>${esc(d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }))}</span></div></header>
${way}<section class="c"><h3>${esc(c.region_title)}</h3>${main}</section>
<div class="side">${right}</div>`;
    if (html !== this._html) {
      this._html = html;
      this._stage.className = `stage${way ? '' : ' noway'}`;
      this._body.innerHTML = html;
    }
    if (sheet !== this._sheet) {
      this._sheet = sheet;
      this._over.innerHTML = sheet;
    }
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
}

})();
