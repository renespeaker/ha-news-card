// Eilband: rotes Band über dem ganzen Dashboard, egal welche Ansicht offen ist. Läuft neben der
// Karte, sobald Home Assistant diese Datei geladen hat. Quellen: NINA-Integration und der Sensor
// für Tagesschau-Eilmeldungen (examples/feeds.yaml) oder die Integration Eilwacht.
import { HOUR, plain, two } from './logic.js';
import { WARN_STYLE, readArea, readPlaces, warnWindow } from './warnmap.js';

export const ALERT_OFF = 'ha-news-card-eilband-aus'; // gesetzt durch „alert: false“ in der Karte
export const ALERT_PLACES = 'ha-news-card-orte'; // Orte und Personen fürs Warnfenster, aus der Karte gemerkt
const OPEN_EVENT = 'ha-nina-warnung'; // andere Karten öffnen damit das Warnfenster: detail { entity_id }
const AREA_ACTION = 'nina_gebiet'; // rest_command aus examples/nina-gebiet.yaml
const ALERT_READ = 'ha-news-card-gelesen';
const ALERT_TEST = 'eilband-test'; // ?eilband-test an der Adresse zeigt ein Beispiel
const NEWS_SENSOR = 'sensor.news_eilmeldung';
const NEWS_FOR = 3 * HOUR; // älter ist keine Eilmeldung mehr, auch wenn sie noch auf der Seite steht
const READ_FOR = 12 * HOUR; // so lange bleibt Weggetipptes weg, auch wenn die Warnung nur verlängert wird
const MIN_WIDTH = 1000; // Handys bleiben ohne Band
const TURN = 8000;
const SHEET_FOR = 90000;
const WINDOW_FOR = 5 * 60000; // das Warnfenster braucht mehr Lesezeit, jede Berührung verlängert
const NO_STATE = ['unavailable', 'unknown', '', undefined, null];
const RANK = { extreme: 4, severe: 3, moderate: 1, minor: 0 };

const safeLink = (u) => (typeof u === 'string' && /^https?:\/\//i.test(u) ? u : null);
const time = (v) => {
  const t = Date.parse(v || '');
  return Number.isFinite(t) ? t : null;
};

/** Alle aktiven Warnsensoren der NINA-Integration. */
export function ninaSensors(hass) {
  const reg = hass.entities || {};
  return Object.keys(hass.states).filter((id) => id.startsWith('binary_sensor.') && reg[id] && reg[id].platform === 'nina' && hass.states[id].state === 'on');
}

/**
 * Eine NINA-Warnung als Meldung oder null, wenn sie kein Band wert ist.
 * d kommt aus der Aktion nina.get_details oder, bei älterem Home Assistant, aus den Attributen.
 * Fehlt die Schwere, wird gezeigt: lieber einmal zu viel als eine Warnung verschluckt.
 * any: auch leichte Warnungen und Entwarnungen, wenn jemand sie gezielt antippt.
 */
export function readWarning(d, now, any = false) {
  const title = plain(d && d.headline) || 'Amtliche Warnung';
  const level = String((d && d.severity) || '').toLowerCase();
  const rank = level in RANK ? RANK[level] : 2;
  const end = time(d && d.expires);
  const clear = /entwarnung|aufhebung/i.test(title);
  const band = rank >= 2 && !clear && !(end && end <= now);
  if (!band && !any) return null;
  return {
    id: `nina|${level}|${d && d.headline ? title : (d && d.id) || title}`,
    label: 'Amtliche Warnung',
    title,
    text: plain(d && d.description),
    todo: plain(d && d.recommended_actions),
    source: plain(d && d.sender) || 'NINA',
    from: time(d && d.start),
    end,
    link: safeLink(d && d.web),
    rank,
    clear,
    band,
    nina: (d && d.id) || null,
    raw: { text: (d && d.description) || '', todo: (d && d.recommended_actions) || '' },
  };
}

/** „Stand: 21.10.2026 11:25 Uhr“ in der Zeitzone des Geräts. */
export function readStand(s) {
  const m = /(\d{1,2})\.(\d{1,2})\.(\d{4}),?\s+(\d{1,2}):(\d{2})/.exec(s || '');
  return m ? new Date(+m[3], m[2] - 1, +m[1], +m[4], +m[5]).getTime() : null;
}

/** Laufende Eilmeldungen aus dem eigenen Sensor (breakingNews) oder aus Eilwacht (titles, urls). */
export function readBreaking(hass, now) {
  const reg = hass.entities || {};
  const own = hass.states[NEWS_SENSOR];
  let list = [];
  if (own && !NO_STATE.includes(own.state)) {
    const raw = own.attributes && own.attributes.breakingNews;
    list = Array.isArray(raw) ? raw : [];
  } else {
    const id = Object.keys(reg).find((e) => reg[e].platform === 'eilwacht' && reg[e].translation_key === 'breaking_active');
    const s = id && hass.states[id];
    if (s && s.state === 'on') {
      const { titles, urls } = s.attributes;
      list = (Array.isArray(titles) ? titles : []).map((headline, i) => ({ headline, url: urls && urls[i], seen: time(s.last_changed) }));
    }
  }
  return list.map((n) => {
    const title = plain(n && n.headline);
    if (!title) return null;
    const from = readStand(n.date) || n.seen || null;
    if (from && now - from > NEWS_FOR) return null;
    let link = null;
    try { link = n.url ? safeLink(new URL(n.url, 'https://www.tagesschau.de/').href) : null; } catch (e) { /* ohne Link */ }
    return { id: `news|${n.id || title}`, label: 'Eilmeldung', title, text: plain(n.text), todo: '', source: 'Tagesschau', from, end: null, link, rank: 3 };
  }).filter(Boolean);
}

/** Was im Band steht: Schwerstes zuerst, Weggetipptes und Doppeltes nicht. */
export function pickAlerts(list, read, now) {
  const seen = new Set();
  return list.filter((a) => {
    if (seen.has(a.id) || now - (read[a.id] || 0) < READ_FOR) return false;
    seen.add(a.id);
    return true;
  }).sort((a, b) => b.rank - a.rank);
}

/** „21:05“, an einem anderen Tag mit Datum. */
const clock = (t, now) => {
  const d = new Date(t);
  const hm = `${two(d.getHours())}:${two(d.getMinutes())}`;
  return d.toDateString() === new Date(now).toDateString() ? hm : `${d.getDate()}.${d.getMonth() + 1}., ${hm}`;
};

export function alertMeta(a, now) {
  const t = [a.source];
  if (a.from && a.from > now) t.push(`ab ${clock(a.from, now)} Uhr`);
  else if (a.label === 'Eilmeldung' && a.from) t.push(`${clock(a.from, now)} Uhr`);
  if (a.end) t.push(`bis ${clock(a.end, now)} Uhr`);
  return t.join(' · ');
}

/** Ausgedachtes Gebiet um das eigene Haus, damit sich das Warnfenster ohne echte Warnung ansehen lässt. */
const exampleArea = ({ lat, lon }) => [[[-0.016, 0.006], [-0.007, 0.011], [0.006, 0.009], [0.014, 0.002], [0.019, -0.009], [0.018, -0.018], [0.012, -0.02], [0.002, -0.017], [-0.011, -0.01], [-0.017, -0.001]].map(([x, y]) => [lon + x, lat + y])];

const EXAMPLE = [
  { id: 'test|1', label: 'Amtliche Warnung', title: 'Beispiel: Unwetterwarnung vor schweren Sturmböen', text: 'So sieht eine amtliche Warnung aus. Dieses Beispiel erscheint nur mit „eilband-test“ in der Adresse.', todo: 'Fenster und Türen schließen, lose Gegenstände im Garten sichern.', source: 'Deutscher Wetterdienst', from: null, end: null, link: null, rank: 4, clear: false, band: true, nina: 'test', raw: { text: 'So sieht eine amtliche Warnung aus. Dieses Beispiel erscheint nur mit „eilband-test“ in der Adresse.', todo: 'Fenster und Türen schließen.<br/>Lose Gegenstände im Garten sichern.<br/>Informieren Sie sich im Radio.<br/>Notruf 110 und 112 nur im Notfall wählen.' } },
  { id: 'test|2', label: 'Eilmeldung', title: 'Beispiel: So sieht eine Eilmeldung der Tagesschau aus', text: 'Der Kurztext steht hier, der QR-Code führt zum Artikel.', todo: '', source: 'Tagesschau', from: null, end: null, link: 'https://www.tagesschau.de/', rank: 3 },
];

const ALERT_STYLE = `
*{box-sizing:border-box}
:host{all:initial;font-family:Inter,Roboto,system-ui,sans-serif}
.band{position:fixed;top:0;right:0;height:56px;display:flex;align-items:stretch;background:#B3261E;color:#fff;box-shadow:0 2px 10px rgba(0,0,0,.3);animation:in .3s ease-out}
@keyframes in{from{transform:translateY(-100%)}}
@media (prefers-reduced-motion:reduce){.band{animation:none}}
button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
button:focus-visible{outline:3px solid #fff;outline-offset:-4px}
.open{flex:1;min-width:0;display:flex;align-items:center;gap:14px;padding:0 16px;text-align:left}
.label{flex:none;background:#fff;color:#B3261E;font-size:15px;font-weight:700;border-radius:8px;padding:6px 10px}
.t{flex:1;min-width:0;font-size:19px;line-height:1.2;font-weight:600;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.m{flex:none;max-width:270px;font-size:14px;line-height:1.25;text-align:right}
.read{flex:none;padding:0 20px;font-size:16px;font-weight:600;background:rgba(0,0,0,.18)}
.shade{position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:40px}
.sheet{width:820px;max-width:100%;max-height:100%;display:flex;flex-direction:column;background:#fff;color:#16202A;border-radius:18px;border-top:10px solid #B3261E;overflow:hidden}
.sheet[data-dark]{background:#182028;color:#E8EEF2}
.body{display:flex;gap:28px;padding:26px 30px 8px;overflow:auto}
.txt{flex:1;min-width:0;font-size:19px;line-height:1.45}
h2{margin:12px 0 6px;font-size:28px;line-height:1.2}
p{margin:12px 0;white-space:pre-line}
.src{font-size:16px;opacity:.75}
.side{flex:none;width:190px;font-size:15px;line-height:1.3;text-align:center}
.qr{width:190px;height:190px;border-radius:10px;display:block;margin-bottom:8px}
.sheet .label{background:#B3261E;color:#fff;display:inline-block}
.foot{display:flex;gap:12px;justify-content:flex-end;padding:16px 30px 24px}
.foot button{min-height:52px;padding:0 24px;font-size:18px;font-weight:600;border-radius:12px;border:2px solid currentColor}
.foot .read{background:#B3261E;border-color:#B3261E;color:#fff}
${WARN_STYLE}`;

export function startAlert(win, qr) {
  if (win.__haNewsAlert) return;
  win.__haNewsAlert = true;
  const doc = win.document;
  const details = {}; // je Warnsensor { key, data }, damit jede Warnung nur einmal abgefragt wird
  let host = null;
  let root = null;
  let list = [];
  let at = 0;
  let turned = 0;
  let open = null;
  let wanted = null; // Warnsensor, den eine andere Karte zeigen möchte
  const areas = {}; // je Warnung { area, again }; area undefined = unterwegs, null = nicht abrufbar
  let shut = 0;
  let html = '';

  const load = (key) => {
    try { return JSON.parse(win.localStorage.getItem(key)); } catch (e) { return null; }
  };
  let read = load(ALERT_READ) || {};
  const e = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

  /** Einzelheiten einer Warnung; undefined, solange sie noch unterwegs sind. */
  const detail = (hass, id) => {
    const a = hass.states[id].attributes || {};
    if (a.headline || !(hass.services && hass.services.nina && hass.services.nina.get_details)) return a;
    const key = a.id || hass.states[id].last_changed;
    const d = details[id];
    if (d && d.key === key && (d.data || Date.now() < d.again)) return d.data || d.last;
    const next = { key, data: null, last: undefined, again: Date.now() + 60000 };
    details[id] = next;
    hass.callService('nina', 'get_details', {}, { entity_id: id }, false, true)
      .then((r) => { next.data = (r && r.response && r.response[id]) || null; if (!next.data) next.last = a; })
      .catch(() => { next.last = a; }) // ohne Einzelheiten steht wenigstens „Amtliche Warnung“ da
      .then(() => tick());
    return d && d.key === key ? d.last : undefined;
  };

  /** Gebiet einer Warnung über Home Assistant; undefined, solange es noch unterwegs ist. */
  const areaOf = (hass, id) => {
    const had = areas[id];
    if (had && (had.area || Date.now() < had.again)) return had.area;
    const next = { area: had ? null : undefined, again: Date.now() + 60000 };
    areas[id] = next;
    hass.callService('rest_command', AREA_ACTION, { id }, undefined, false, true)
      .then((r) => { next.area = readArea(r && r.response && r.response.content); })
      .catch(() => { next.area = null; })
      .then(() => tick());
    return next.area;
  };
  /** Das Fenster mit Karte gibt es nur mit eingerichtetem rest_command und genug Platz, sonst bleibt das einfache Blatt. */
  const hasMap = (hass, a) => !!(a && a.nina && win.innerWidth >= MIN_WIDTH && (a.nina === 'test' || (hass.services && hass.services.rest_command && hass.services.rest_command[AREA_ACTION])));

  const show = (hass, a) => {
    open = a;
    shut = Date.now() + (hasMap(hass, a) ? WINDOW_FOR : SHEET_FOR);
  };

  const done = (a) => {
    const now = Date.now();
    read = Object.fromEntries(Object.entries({ ...read, [a.id]: now }).filter(([, t]) => now - t < READ_FOR));
    try { win.localStorage.setItem(ALERT_READ, JSON.stringify(read)); } catch (x) { /* gilt dann bis zum Neuladen */ }
    open = null;
    tick();
  };

  /** Das Band lässt die Seitenleiste frei, damit man die Ansicht weiter wechseln kann. */
  const left = () => {
    const ha = doc.querySelector('home-assistant');
    const main = ha && ha.shadowRoot && ha.shadowRoot.querySelector('home-assistant-main');
    const panel = main && main.shadowRoot && main.shadowRoot.querySelector('partial-panel-resolver');
    const x = panel ? panel.getBoundingClientRect().left : 0;
    return x > 0 && x < win.innerWidth / 2 ? Math.round(x) : 0;
  };

  /** Uhr im Warnfenster, getrennt vom Rest: sonst spränge beim Lesen jede Minute der Text zurück. */
  const setClock = (now) => {
    const box = root.querySelector('.clk');
    if (!box) return;
    const d = new Date(now);
    const t = [`${two(d.getHours())}:${two(d.getMinutes())}`, d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })];
    [...box.children].forEach((x, i) => { if (x.textContent !== t[i]) x.textContent = t[i]; });
  };

  const paint = (hass) => {
    const a = list[at];
    if (!a && !open) {
      if (host) host.remove();
      host = null;
      html = '';
      return;
    }
    if (!host) {
      host = doc.createElement('div');
      host.id = 'ha-news-eilband';
      host.style.cssText = 'position:fixed;z-index:2147483000;top:0;left:0'; // unter der Nacht-Ebene von ha-sysinfo-card
      root = host.attachShadow({ mode: 'open' });
      root.addEventListener('click', (ev) => {
        const el = ev.target;
        const act = el.closest && el.closest('[data-do]');
        if (act) {
          if (act.dataset.do === 'open') { const ha = doc.querySelector('home-assistant'); show(ha.hass, list[at]); tick(); }
          else if (act.dataset.do === 'read') { const x = open || list[at]; if (x) done(x); }
          else { open = null; tick(); }
        } else if (el.classList && el.classList.contains('shade')) { open = null; tick(); }
      });
      root.addEventListener('pointerdown', () => { if (open) shut = Math.max(shut, Date.now() + SHEET_FOR); });
      root.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && open) { open = null; tick(); } });
      doc.body.appendChild(host);
    }
    const now = Date.now();
    let next = `<style>${ALERT_STYLE}</style>`;
    if (a) {
      next += `<div class="band" role="alert" style="left:${left()}px"><button class="open" data-do="open"><span class="label">${e(a.label)}</span><span class="t">${e(a.title)}</span><span class="m">${e(alertMeta(a, now))}${list.length > 1 ? `<br>${at + 1} von ${list.length}` : ''}</span></button><button class="read" data-do="read">Gelesen</button></div>`;
    }
    if (hasMap(hass, open)) {
      const memo = load(ALERT_PLACES) || {};
      const places = readPlaces(hass, memo.places, memo.persons);
      const test = open.nina === 'test';
      const area = test ? (places[0] ? [exampleArea(places[0])] : null) : areaOf(hass, open.nina);
      next += warnWindow(open, area, places, {
        e, meta: alertMeta(open, now), code: open.link ? qr(open.link) : '', dark: !!(hass.themes && hass.themes.darkMode), note: test ? 'Beispiel, keine echte Warnung' : '', scale: Math.min(win.innerWidth / 1280, win.innerHeight / 1024),
      });
    } else if (open) {
      const code = open.link ? qr(open.link) : '';
      const dark = hass && hass.themes && hass.themes.darkMode;
      next += `<div class="shade"><div class="sheet" role="dialog" aria-modal="true" aria-label="${e(open.title)}"${dark ? ' data-dark' : ''}><div class="body"><div class="txt"><span class="label">${e(open.label)}</span><h2>${e(open.title)}</h2><div class="src">${e(alertMeta(open, now))}</div>${open.text ? `<p>${e(open.text)}</p>` : ''}${open.todo ? `<p><b>Was tun:</b> ${e(open.todo)}</p>` : ''}</div>${code ? `<div class="side">${code}Mehr am Handy lesen</div>` : ''}</div><div class="foot"><button data-do="close">Schließen</button><button class="read" data-do="read">Gelesen</button></div></div></div>`;
    }
    if (next === html) { setClock(now); return; }
    const was = root.querySelector('.shade');
    const slide = !root.querySelector('.band');
    html = next;
    root.innerHTML = next;
    const band = root.querySelector('.band');
    if (band && !slide) band.style.animation = 'none'; // nur beim ersten Erscheinen hereinfahren
    setClock(now);
    if (open && !was) root.querySelector('[data-do="close"]').focus({ preventScroll: true });
  };

  function tick() {
    const ha = doc.querySelector('home-assistant');
    const hass = ha && ha.hass;
    if (!hass || !hass.states) return;
    const now = Date.now();
    const test = win.location.search.includes(ALERT_TEST);
    let all = test ? [...EXAMPLE] : [];
    let wait = false;
    if (win.innerWidth >= MIN_WIDTH && (test || !load(ALERT_OFF))) {
      for (const id of ninaSensors(hass)) {
        const d = detail(hass, id);
        if (d === undefined) wait = true;
        else all.push(readWarning(d, now));
      }
      all.push(...readBreaking(hass, now));
    } else all = [];
    if (wait && list.length) return; // kein Flackern, während die Einzelheiten einer Verlängerung laden
    const id = list[at] && list[at].id;
    list = pickAlerts(all.filter(Boolean), read, now);
    const same = list.findIndex((a) => a.id === id);
    if (same < 0) { at = 0; turned = now; }
    else if (now - turned >= TURN && !open) { at = (same + 1) % list.length; turned = now; }
    else at = same;
    if (wanted) {
      const s = hass.states[wanted];
      const d = s && s.state === 'on' ? detail(hass, wanted) : null;
      if (d !== undefined) { if (d) show(hass, readWarning(d, now, true)); wanted = null; }
    }
    if (open && now > shut) open = null;
    paint(hass);
  }

  win.addEventListener(OPEN_EVENT, (ev) => { wanted = (ev.detail && ev.detail.entity_id) || null; tick(); });
  win.setInterval(tick, 1000);
  tick();
}
