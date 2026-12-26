export const HOUR = 3600000;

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
export function plain(html) {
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
export function when(s) {
  const t = Date.parse(String(s || '').trim().replace(/([+-]\d\d)(\d\d)$/, (m, a, b, i, all) => (/T/.test(all) ? `${a}:${b}` : m)));
  return Number.isFinite(t) ? t : null;
}

/** Manche Zeitung liefert Bilder mit 4000 Pixeln Breite; so groß zeigt sie kein Panel. */
const slim = (u) => u && u.replace(/([?&]w=)\d{4,}(?=&|$)/, '$11000');

const safeUrl = (u) => (typeof u === 'string' && /^https?:\/\//i.test(u) ? u : null);

/** Angehängtes Video oder Audio (Podcast-Feeds); steht bei Feedparser unter "links". */
function media(e) {
  const l = [].concat(e.links || [], e.enclosures || []).find((x) => x && /^(?:video|audio)\//.test(x.type || '') && safeUrl(x.href));
  return l ? { media: l.href } : {};
}

/** Ein Eintrag aus dem Attribut "entries" von Feedparser, vereinheitlicht. */
export function readEntry(e, source, order = 0) {
  if (!e || typeof e !== 'object') return null;
  let title = plain(e.title);
  const paid = /^\[([^\]]{1,6}\+)\]\s*/.exec(title);
  if (paid) title = title.slice(paid[0].length);
  title = title.replace(/^(?:[A-ZÄÖÜ]{2,7}(?:-[A-ZÄÖÜ]{1,5})?:\s*)+/, '');
  // Google News hängt „ - Quelle“ an den Titel und wiederholt beides als Kurztext.
  const google = /^https:\/\/news\.google\.com\//.test(e.link || '');
  if (google) title = title.replace(/\s+-\s+(?:(?!\s-\s).)+$/, '');
  // Der Deutschlandfunk stellt ein Stichwort voran: „Karibik - US-Kriegsschiff vor Kuba“.
  if (/^https:\/\/www\.deutschlandfunk\.de\//.test(e.link || '')) title = title.replace(/^.{2,60}?\s+-\s+(?=.{25})/, '');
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
    ...media(e),
    source,
    order,
  };
}

/** Vergleichsschlüssel ohne Ziffern, damit von „Update Nr. 11“ und „Nr. 12“ nur das neuere bleibt. */
const key = (s) => s.toLowerCase().replace(/[^\p{L}]+/gu, ' ').trim();
const words = (s) => new Set(key(s).split(' ').filter((w) => w.length > 4));

export function similar(a, b) {
  if (key(a) === key(b)) return true;
  const x = words(a);
  const y = words(b);
  const same = [...x].filter((w) => y.has(w)).length;
  return same >= 3 && same / Math.min(x.size, y.size) >= 0.6;
}

/** Doppelte entfernen; bei gleichen Meldungen bleibt die zuerst genannte, außer nur die andere hat einen Kurztext oder ist frei lesbar. */
export function unique(items) {
  const out = [];
  for (const i of items) {
    const at = out.findIndex((o) => (o.link && o.link === i.link) || similar(o.title, i.title));
    if (at < 0) out.push(i);
    else if ((!out[at].text && i.text) || (out[at].paid && !i.paid && i.text)) out[at] = i;
  }
  return out;
}

const has = (list, s) => list.some((w) => s.toLowerCase().includes(String(w).toLowerCase()));

export const isHarsh = (i) => HARSH.test(`${i.title} ${i.text}`);
export const isWay = (i, extra = []) => WAY.test(i.title) || has(extra, i.title);

/** Punkte für die Reihenfolge, in Stunden: neu ist gut, Nähe zählt extra, Bezahlartikel und Randorte rutschen ab. */
function rank(i, near, far, now) {
  const age = i.t === null ? 48 : Math.max(0, (now - i.t) / HOUR);
  const place = has(near, i.title) ? 24 : has(near, i.text) ? 12 : has(far, i.title) ? -18 : 0;
  return -age + place - (i.paid ? 12 : 0);
}

/**
 * Regionale Meldungen aufteilen: unterwegs (bis 3), Aufmacher und Liste, zusammen `count`.
 * Eine Quelle füllt höchstens die Hälfte der Liste, solange es andere gibt.
 */
export function region(items, { now, near = [], far = [], way = [], count = 8, wayMax = 3, wayHours = 24, hours = 96 }) {
  const byNew = (a, b) => (b.t || 0) - (a.t || 0);
  const all = unique([...items].sort(byNew));
  const young = (i, h) => i.t !== null && now - i.t < h * HOUR;
  const road = all.filter((i) => isWay(i, way) && young(i, wayHours))
    .sort((a, b) => ACUTE.test(b.title) - ACUTE.test(a.title) || !!a.paid - !!b.paid).slice(0, wayMax);
  const left = all.filter((i) => !road.includes(i)).sort((a, b) => rank(b, near, far, now) - rank(a, near, far, now));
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

/**
 * Top-Meldungen: je Quelle gilt die Reihenfolge des Feeds, weil die Redaktion sie festlegt.
 * Die Quellen wechseln sich ab; zuerst kommt von jeder die oberste.
 */
export function tops(items, { now, count = 5, hours = 36, not = [] }) {
  const mixed = [];
  const at = {};
  for (const i of [...items].sort((a, b) => a.order - b.order)) {
    const n = at[i.entity] = (at[i.entity] || 0) + 1;
    mixed.push({ i, n });
  }
  mixed.sort((a, b) => a.n - b.n);
  const all = unique(mixed.map((m) => m.i)).filter((i) => !not.some((o) => o.link === i.link || similar(o.title, i.title)));
  const young = all.filter((i) => i.t !== null && now - i.t < hours * HOUR);
  return (young.length ? young : all).slice(0, count);
}

/** "06:00-09:00" als Minuten seit Mitternacht; false schaltet den Morgenmodus ab. */
export function readMorning(v) {
  if (v === false || v === null || v === '') return null;
  const m = /^(\d{1,2}):(\d\d)\s*[-–]\s*(\d{1,2}):(\d\d)$/.exec(String(v).trim());
  const [from, to] = m ? [m[1] * 60 + Number(m[2]), m[3] * 60 + Number(m[4])] : [];
  if (!m || !(from < to) || to > 1440) throw new Error('ha-news-card: "morning" braucht die Form "06:00-09:00" oder false');
  return { from, to };
}

export const isMorning = (m, d) => !!m && d.getHours() * 60 + d.getMinutes() >= m.from && d.getHours() * 60 + d.getMinutes() < m.to;

/** Fünf Schlagzeilen für morgens: drei aus der Region, dazu Deutschland und Welt. */
export function headlines(regional, others, count = 5) {
  const first = others.map((s) => s[0]).filter(Boolean);
  const near = regional.slice(0, Math.max(0, count - first.length));
  return [...near, ...first];
}

export const two = (n) => String(n).padStart(2, '0');
const DAY = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

/** „vor 12 min“, „heute 07:10“, „gestern 10:54“, „Montag 15:18“ oder „12.12.“ */
export function ago(t, now) {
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
export function readFeeds(v, where) {
  const list = v === undefined || v === null ? [] : [].concat(v);
  return list.map((f) => {
    const o = typeof f === 'string' ? { entity: f } : f || {};
    if (typeof o.entity !== 'string' || !/^sensor\./.test(o.entity)) throw new Error(`ha-news-card: Unter "${where}" fehlt bei einem Feed "entity: sensor.…"`);
    return { entity: o.entity, name: o.name || '' };
  });
}

/** Alle Meldungen einer Rubrik und die Feeds, die gerade nichts liefern. */
export function collect(states, feeds, { hide = [], quiet = true } = {}) {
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
export function remember(mem, items, now) {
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
export const isNew = (mem, i, now, since = now - HOUR) => {
  const t = mem && mem.first ? mem.first[idOf(i)] : 0;
  return t > 0 && t >= since && now - t < HOUR;
};

/** Livesender: YouTube-Kanal (zeigt, was dort gerade live läuft) oder ein festes Video. */
export function readLive(list) {
  if (list === undefined || list === null) return [];
  return [].concat(list).map((s) => {
    const { name, channel, video } = s || {};
    const ok = name && (video ? /^[\w-]{11}$/.test(video) : /^UC[\w-]{22}$/.test(channel || ''));
    if (!ok) throw new Error('ha-news-card: Unter "live" braucht jeder Sender "name" und "channel" (YouTube-Kanal-ID, UC…) oder "video" (YouTube-Video-ID)');
    return { name: String(name), channel, video };
  });
}

/** Ohne Lautsprecher bittet `captions` YouTube um Untertitel; nicht jeder Livestream hat welche. */
export function liveUrl(s, origin, captions = false) {
  const q = new URLSearchParams({ autoplay: 1, mute: 1, playsinline: 1, rel: 0, hl: 'de', enablejsapi: 1, origin });
  if (captions) {
    q.set('cc_load_policy', 1);
    q.set('cc_lang_pref', 'de');
  }
  if (!s.video) q.set('channel', s.channel);
  return `https://www.youtube.com/embed/${s.video || 'live_stream'}?${q}`;
}
