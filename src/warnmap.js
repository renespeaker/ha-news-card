// Warnfenster: zeigt eine NINA-Warnung mit ihrem Gebiet auf der Landkarte. Die Fläche holt Home Assistant
// über rest_command.nina_gebiet (examples/nina-gebiet.yaml), weil der Browser sie nicht direkt laden darf.
import { plain } from './logic.js';

// OpenStreetMap verlangt den Referer (Nutzungsregeln), Home Assistant verbietet ihn: deshalb referrerpolicy am Bild.
const OSM = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const MAP_W = 860;
const GONE = '#C4C4C4'; // so färbt NINA aufgehobene Gebiete
const COUNT = 5; // mehr Orte passen nicht neben die Karte

// ---------- Rechnen ----------

export function project(lat, lon, z) {
  const n = 256 * 2 ** z;
  const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return { x: ((lon + 180) / 360) * n, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n };
}

/** GeoJSON zu einer Liste von Flächen, je Fläche Ringe aus [lon, lat]. Aufgehobene Teile nur, wenn nichts anderes da ist. */
export function readArea(geo) {
  let g = geo;
  if (typeof g === 'string') { try { g = JSON.parse(g); } catch (e) { return null; } }
  const list = g && Array.isArray(g.features) ? g.features : g && g.geometry ? [g] : null;
  if (!list) return null;
  const live = list.filter((f) => !(f && f.properties && String(f.properties.fillColor).toUpperCase() === GONE));
  const ok = (ring) => Array.isArray(ring) && ring.length >= 3 && ring.every((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]));
  const out = [];
  const add = (x) => {
    if (!x) return;
    if (x.type === 'GeometryCollection') (x.geometries || []).forEach(add);
    const polys = x.type === 'Polygon' ? [x.coordinates] : x.type === 'MultiPolygon' ? x.coordinates : [];
    (polys || []).forEach((p) => { if (Array.isArray(p) && p.length && p.every(ok)) out.push(p); });
  };
  (live.length ? live : list).forEach((f) => add(f && f.geometry));
  return out.length ? out : null;
}

const inRing = (ring, x, y) => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i];
    const [c, d] = ring[j];
    if ((b > y) !== (d > y) && x < ((c - a) * (y - b)) / (d - b) + a) hit = !hit;
  }
  return hit;
};
/** Liegt der Punkt in der Fläche? Ring 0 ist der Rand, weitere Ringe sind Löcher. */
const inPoly = (poly, x, y) => inRing(poly[0], x, y) && !poly.slice(1).some((r) => inRing(r, x, y));

/** Abstand in Metern zum nächsten Rand einer Fläche. */
function edge(poly, lat, lon) {
  const ky = 111195;
  const kx = ky * Math.cos((lat * Math.PI) / 180);
  let best = Infinity;
  for (const ring of poly) {
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      const ax = (p[0] - lon) * kx;
      const ay = (p[1] - lat) * ky;
      const dx = (q[0] - p[0]) * kx;
      const dy = (q[1] - p[1]) * ky;
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
      best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
    });
  }
  return best;
}

/** { inside, dist, poly } für einen Ort: poly ist die Fläche, in der er liegt, sonst die nächste. */
export function locate(area, { lat, lon }) {
  const inside = area.find((p) => inPoly(p, lon, lat));
  if (inside) return { inside: true, dist: 0, poly: inside };
  return area.map((poly) => ({ inside: false, dist: edge(poly, lat, lon), poly })).sort((a, b) => a.dist - b.dist)[0];
}

export const far = (m) => (m < 950 ? `${Math.max(50, Math.round(m / 50) * 50)} m` : m < 9950 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(m / 1000)} km`);

/** Ausschnitt { zoom, x, y } (linke obere Ecke in Pixeln), der alle Punkte zeigt; null, wenn er kleiner als min wäre. */
export function fit(points, w, h, min) {
  const p = points.map(([lon, lat]) => project(lat, lon, 0));
  const x0 = Math.min(...p.map((q) => q.x));
  const x1 = Math.max(...p.map((q) => q.x));
  const y0 = Math.min(...p.map((q) => q.y));
  const y1 = Math.max(...p.map((q) => q.y));
  const zoom = Math.min(14.5, Math.log2((w - 120) / Math.max(x1 - x0, 1e-9)), Math.log2((h - 130) / Math.max(y1 - y0, 1e-9)));
  if (zoom < min) return null;
  const k = 2 ** zoom;
  return { zoom, x: ((x0 + x1) / 2) * k - w / 2, y: ((y0 + y1) / 2) * k - h / 2 };
}

/**
 * Ring in Pixeln als SVG-Pfad mit runden Ecken. Nur fürs Auge: gerechnet wird immer mit der amtlichen Fläche.
 * Dicht neben einem Ort (keep) bleibt die Ecke fast spitz, damit er nicht auf der falschen Seite zu liegen scheint.
 */
export function smooth(ring, keep = [], radius = 34) {
  const p = ring.filter((q, i) => { const o = ring[(i + 1) % ring.length]; return Math.hypot(q[0] - o[0], q[1] - o[1]) > 0.5; });
  const f = (q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
  if (p.length < 3) return `M${ring.map(f).join('L')}Z`;
  return `${p.map((c, i) => {
    const r = keep.some((k) => Math.hypot(k[0] - c[0], k[1] - c[1]) < 2 * radius) ? 6 : radius;
    const to = (o) => { const d = Math.hypot(o[0] - c[0], o[1] - c[1]); const t = Math.min(r, d / 2) / d; return [c[0] + (o[0] - c[0]) * t, c[1] + (o[1] - c[1]) * t]; };
    return `${i ? 'L' : 'M'}${f(to(p[(i || p.length) - 1]))}Q${f(c)} ${f(to(p[(i + 1) % p.length]))}`;
  }).join('')}Z`;
}

// ---------- Texte ----------

/** HTML zu Text mit Absätzen: harte Umbrüche mitten im Satz verschwinden, Aufzählungen bleiben. */
export function paragraphs(html) {
  const out = [];
  let gap = true;
  for (const raw of String(html === null || html === undefined ? '' : html).split(/<br\s*\/?>|<\/p>|\n/i)) {
    const line = plain(raw);
    if (!line) { gap = true; continue; }
    if (!gap && out.length && !/[.!?:;]$/.test(out[out.length - 1]) && !/^[-–•*]\s/.test(line)) out[out.length - 1] += ` ${line}`;
    else out.push(line);
    gap = false;
  }
  return out;
}

/** Verhaltenshinweise als einzelne Schritte; was der Wetterdienst davor über die Gefahr schreibt, steht in danger. */
export function readSteps(html) {
  const all = paragraphs(html);
  const at = all.findIndex((l) => /^Handlungsempfehlungen:?/i.test(l));
  const text = at < 0 && /Handlungsempfehlungen:/i.test(all.join(' ')) ? all.join(' ').split(/Handlungsempfehlungen:/i) : null;
  const danger = text ? text[0].trim() : at > 0 ? all.slice(0, at).join(' ') : '';
  const src = text ? [text[1]] : at < 0 ? all : all.slice(at).map((l) => l.replace(/^Handlungsempfehlungen:?\s*/i, ''));
  const steps = src
    .flatMap((l) => (text || at >= 0 ? l.split(/;\s+/) : [l]))
    .flatMap((l) => l.replace(/^[-–•*]\s+/, '').split(/(?<=[^\s.]{2}[.!?])\s+(?=[A-ZÄÖÜ])/u))
    .map((l) => l.trim().replace(/[.;]$/, ''))
    .filter(Boolean)
    .map((l) => l[0].toUpperCase() + l.slice(1));
  return { steps: [...new Set(steps)], danger };
}

// ---------- Orte ----------

const KIND = [['home', /zuhause|zu hause|^home$/i], ['kita', /kita|kinderg|krippe/i], ['school', /schul/i], ['work', /büro|arbeit|office|^hq$|firma/i]];

/** Orte aus den Zonen von Home Assistant, Zuhause immer zuerst. places: Zonen oder { zone, name }. */
export function readPlaces(hass, places, persons) {
  const st = hass.states;
  const cfg = hass.config || {};
  const list = [{ zone: 'zone.home' }, ...[].concat(places || []).map((p) => (typeof p === 'string' ? { zone: p } : p || {})).filter((p) => p.zone !== 'zone.home')];
  const allowed = Array.isArray(persons) ? persons : null;
  return list.map(({ zone, name }, i) => {
    const s = st[zone];
    const a = (s && s.attributes) || {};
    const lat = Number(a.latitude ?? (i ? NaN : cfg.latitude));
    const lon = Number(a.longitude ?? (i ? NaN : cfg.longitude));
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const label = name || (i ? a.friendly_name || zone.slice(5) : 'Zuhause');
    const here = (a.persons || []).filter((p) => st[p] && (!allowed || allowed.includes(p))).map((p) => st[p].attributes.friendly_name || p.slice(7));
    return { id: zone, name: label, kind: i ? (KIND.find(([, r]) => r.test(label)) || ['pin'])[0] : 'home', lat, lon, here };
  }).filter(Boolean).slice(0, COUNT);
}

/** Die Antwort in der Kopfzeile. */
export function answer(places, clear) {
  if (clear) return 'Entwarnung';
  const home = places.find((p) => p.id === 'zone.home');
  if (home && home.at.inside) return 'Euer Haus liegt im Warngebiet';
  const hit = places.filter((p) => p.at.inside).map((p) => p.name);
  if (hit.length) return `${hit.length > 1 ? `${hit.slice(0, -1).join(', ')} und ${hit[hit.length - 1]} liegen` : `${hit[0]} liegt`} im Warngebiet, euer Haus nicht`;
  return 'Euer Haus liegt nicht im Warngebiet';
}

// ---------- Fenster ----------

const PATH = {
  warn: '<path d="M12 3.500 2.500 20h19zM12 10v4.500M12 17.300v.2"/>',
  ok: '<path d="M4 12.500l5 5L20 6.500"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  home: '<path d="M4 11 12 4l8 7M6 9.500V20h12V9.500M10 20v-5h4v5"/>',
  school: '<path d="M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0V11"/>',
  kita: '<circle cx="12" cy="12" r="9"/><path d="M8.500 14.500c2 2.500 5 2.500 7 0M9 9.500v.2M15 9.500v.2"/>',
  work: '<path d="M3 8h18v12H3zM8 8V4h8v4M3 13h18"/>',
  pin: '<path d="M12 21s-6.500-5.600-6.500-11a6.500 6.500 0 0 1 13 0c0 5.400-6.500 11-6.500 11z"/><circle cx="12" cy="10" r="2.300"/>',
  win: '<path d="M4 3h16v18H4zM12 3v18M4 12h16"/>',
  radio: '<path d="M3 9h18v11H3zM6 9l11-5"/><circle cx="8" cy="14.500" r="2.500"/><path d="M14 13h4M14 16h4"/>',
  phone: '<path d="M5 3h4l2 5-3 2c1 3 3 5 6 6l2-3 5 2v4c0 1-1 2-2 2C10 21 3 13 3 5c0-1 1-2 2-2z"/>',
  drop: '<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>',
  dot: '<path d="M9 6l6 6-6 6"/>',
};
const STEP = [['win', /fenster|türen/i], ['radio', /radio|fernseh|informieren sie sich/i], ['phone', /notruf|110|112/i], ['drop', /wasser|gewässer/i]];
const svg = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${PATH[n]}</svg>`;

export const WARN_STYLE = `
.full{padding:0;background:var(--bg);--bg:#F2F4F6;--card:#FFF;--inner:#EEF1F4;--line:#D9DFE5;--text:#16202A;--muted:#55626E;--border:#B5C0CA;--good:#13795C;--okf:#13795C;--on:#fff}
.full .wm{--a:#E0A100;--at:#8A5D00;--al:#16202A}.full .wm[data-level="high"]{--a:#D64545;--at:#C22F2F;--al:#fff}.full .wm[data-level="off"]{--a:#7A8794;--at:#55626E;--al:#fff}
.full[data-dark]{--bg:#0F1418;--card:#182028;--inner:#1F2933;--line:#26313B;--text:#E8EEF2;--muted:#9AA8B4;--border:#33414D;--good:#5FD4B1;--okf:#5FD4B1;--on:#0F1418}
.full[data-dark] .wm{--a:#F2B544;--at:#F2B544;--al:#16202A}.full[data-dark] .wm[data-level="high"]{--a:#FF6B6B;--at:#FF6B6B;--al:#16202A}.full[data-dark] .wm[data-level="off"]{--a:#9AA8B4;--at:#9AA8B4;--al:#16202A}
.wm{flex:none;width:1280px;height:1024px;padding:16px;display:grid;gap:12px;grid-template-columns:${MAP_W}px minmax(0,1fr);background:var(--bg);color:var(--text);font-size:15px;line-height:1.35;font-variant-numeric:tabular-nums}
.wm .c{background:var(--card);border-radius:12px;padding:18px 20px;overflow:hidden;display:flex;flex-direction:column;min-width:0;min-height:0}
.wm .i{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none;display:block}
.wm h3{margin:0;font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:var(--muted);display:flex;justify-content:space-between;gap:16px;flex:none}
.wm h3 em{font-style:normal;font-weight:600;font-size:13px;letter-spacing:0;text-transform:none}
.wm .hd{grid-column:1/3;flex-direction:row;align-items:center;gap:20px;padding:0 20px}
.wm .ic{width:64px;height:64px;flex:none;border-radius:12px;display:grid;place-items:center;color:var(--at);background:color-mix(in srgb,var(--a) 15%,transparent)}.wm .ic.ok{color:var(--good);background:color-mix(in srgb,var(--good) 15%,transparent)}.wm .ic .i{width:36px;height:36px}
.wm .tt{flex:1;min-width:0}.wm .tt b{display:block;font-size:28px;line-height:1.15;font-weight:700}.wm .tt span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font-size:16px;line-height:1.25;color:var(--muted);margin-top:4px}
.wm .clk{flex:none;text-align:right}.wm .clk b{display:block;font-size:34px;line-height:1;font-weight:700}.wm .clk span{font-size:13px;color:var(--muted)}
.wm .hd button{flex:none;height:46px;padding:0 16px;border:1px solid var(--border);border-radius:10px;display:flex;align-items:center;gap:8px;font-size:15px;font-weight:700}
.wm button:focus-visible{outline:3px solid var(--text);outline-offset:2px}
.wm .mp{padding:0;position:relative;background:var(--inner)}
.wm .mp img{position:absolute;display:block;max-width:none;filter:saturate(.45) brightness(1.05)}
.full[data-dark] .mp img{filter:invert(1) hue-rotate(180deg) saturate(.35) brightness(.82) contrast(.9)}
.wm .mp>svg{position:absolute;inset:0;width:100%;height:100%}
.wm .pn{position:absolute;transform:translate(-50%,-17px);display:flex;flex-direction:column;align-items:center}.wm .pn.home{transform:translate(-50%,-22px)}
.wm .pn i{width:34px;height:34px;border-radius:50%;background:var(--okf);color:var(--on);display:grid;place-items:center;border:3px solid var(--card);box-shadow:0 2px 8px rgba(0,0,0,.3)}.wm .pn.in i{background:var(--a);color:var(--al)}.wm .pn.na i{background:var(--text);color:var(--card)}
.wm .pn .i{width:18px;height:18px}.wm .pn.home i{width:44px;height:44px}.wm .pn.home .i{width:24px;height:24px}
.wm .pn span{margin-top:5px;background:var(--card);border-radius:8px;padding:3px 9px;font-size:14px;font-weight:700;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.18)}
.wm .lb{position:absolute;transform:translate(-50%,-50%);background:var(--a);color:var(--al);border-radius:8px;padding:6px 12px;font-weight:700;white-space:nowrap;box-shadow:0 1px 5px rgba(0,0,0,.25)}
.wm .nt{position:absolute;left:16px;top:16px;max-width:620px;background:var(--text);color:var(--card);border-radius:18px;padding:7px 14px;font-size:14px;font-weight:600}
.wm .at{position:absolute;right:0;bottom:0;background:var(--card);font-size:10px;color:var(--muted);padding:2px 6px}
.wm .sd{display:flex;flex-direction:column;gap:12px;min-height:0;min-width:0}
.wm .do{flex:0 1 auto}.wm .do div{overflow:auto;margin-top:4px}
.wm .do p{margin:0;display:flex;gap:14px;align-items:center;font-size:18px;font-weight:600;line-height:1.25;padding:11px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere}.wm .do p:last-child{border:0;padding-bottom:2px}.wm .do .i{width:28px;height:28px;color:var(--at)}
.wm .do.mid p{font-size:16px;padding:9px 0}.wm .do.long p{font-size:14px;padding:7px 0;font-weight:500;gap:10px}.wm .do.long .i{width:20px;height:20px}
.wm .pl{flex:1 0 auto}
.wm .rw{flex:1;min-height:56px;display:flex;align-items:center;gap:12px;border-bottom:1px solid var(--line)}.wm .rw:last-child{border:0}
.wm .rw div{flex:1;min-width:0}.wm .rw b{display:block;font-size:18px;line-height:1.2}.wm .rw small{font-size:14px;color:var(--muted)}
.wm .bd{flex:none;border-radius:20px;padding:5px 12px;font-size:14px;font-weight:700;color:var(--good);background:color-mix(in srgb,var(--good) 15%,transparent)}.wm .bd.in{color:var(--at);background:color-mix(in srgb,var(--a) 17%,transparent)}
.wm .ft{grid-column:1/3;flex-direction:row;gap:20px;padding:16px 20px}.wm .ft>div:first-child{flex:1;min-width:0;display:flex;flex-direction:column}
.wm .ft section{overflow:auto;margin-top:6px}.wm .ft p{margin:0 0 6px;font-size:16px;line-height:1.42;white-space:normal}.wm .ft.long p{font-size:15px}
.wm .cd{flex:none;width:100px;font-size:11px;line-height:1.2;text-align:center;color:var(--muted)}.wm .cd .qr{width:84px;height:84px;margin:0 auto 4px;border-radius:6px}
`;

/**
 * Das ganze Fenster als HTML.
 * a: Meldung aus readWarning; area: Flächen, null = nicht abrufbar, undefined = wird noch geladen.
 */
export function warnWindow(a, area, places, { e, meta, code = '', dark = false, note = '', scale = 1 }) {
  const { steps, danger } = readSteps(a.raw.todo);
  const text = [...paragraphs(a.raw.text), ...(danger ? [danger] : [])];
  const size = text.join(' ').length;
  const foot = size > 700 ? 210 : size > 330 ? 168 : 132;
  const h = 1024 - 32 - 112 - 24 - foot;
  const pl = places.map((p) => ({ ...p, at: area ? locate(area, p) : null }));
  const home = pl.find((p) => p.id === 'zone.home');
  const hit = area && pl.some((p) => p.at.inside);
  const level = a.clear ? 'off' : a.rank >= 3 ? 'high' : 'low';
  const title = area ? answer(pl, a.clear) : area === null ? 'Warngebiet nicht abrufbar' : 'Warngebiet wird geladen …';
  const rim = area && home && !home.at.inside && !a.clear ? ` · nächster Rand ${far(home.at.dist)} vom Haus` : '';
  const fine = a.clear || (area && !hit);

  // Ausschnitt: möglichst alles, sonst die Fläche in der Nähe, zuletzt nur die eigenen Orte.
  let map = '';
  if (pl.length) {
    const spots = pl.map((p) => [p.lon, p.lat]);
    const near = area && (home || pl[0]).at.poly;
    const all = area ? area.flatMap((p) => p[0]) : [];
    const view = (area && (fit([...spots, ...all], MAP_W, h, 10) || fit([...spots, ...near[0]], MAP_W, h, 10) || fit([spots[0], ...near[0]], MAP_W, h, 9))) || fit(spots, MAP_W, h, 0);
    const px = ([lon, lat]) => { const q = project(lat, lon, view.zoom); return [q.x - view.x, q.y - view.y]; };
    const z = Math.round(view.zoom);
    const s = 256 * 2 ** (view.zoom - z);
    for (let x = Math.floor(view.x / s); x * s < view.x + MAP_W; x++) {
      for (let y = Math.floor(view.y / s); y * s < view.y + h; y++) {
        if (y < 0 || y >= 2 ** z) continue;
        map += `<img alt="" referrerpolicy="strict-origin-when-cross-origin" draggable="false" src="${OSM.replace('{z}', z).replace('{x}', ((x % 2 ** z) + 2 ** z) % 2 ** z).replace('{y}', y)}" style="left:${(x * s - view.x).toFixed(1)}px;top:${(y * s - view.y).toFixed(1)}px;width:${(s + 0.5).toFixed(1)}px;height:${(s + 0.5).toFixed(1)}px">`;
      }
    }
    const pins = pl.map((p) => ({ p, xy: px([p.lon, p.lat]) }));
    if (area) {
      const shapes = area.map((p) => p.map((r) => r.map(px)));
      map += `<svg viewBox="0 0 ${MAP_W} ${h}">${shapes.map((p) => `<path fill-rule="evenodd" fill="var(--a)" fill-opacity=".24" stroke="var(--a)" stroke-width="4" stroke-linejoin="round" d="${p.map((r) => smooth(r, pins.map((q) => q.xy))).join('')}"/>`).join('')}</svg>`;
      // Beschriftung: Stelle in der Fläche, die keinen Ort verdeckt und möglichst mittig liegt.
      const free = [];
      shapes.forEach((p) => {
        const xs = p[0].map((q) => q[0]);
        const ys = p[0].map((q) => q[1]);
        const [l, r, t, b] = [Math.max(90, Math.min(...xs)), Math.min(MAP_W - 90, Math.max(...xs)), Math.max(70, Math.min(...ys)), Math.min(h - 40, Math.max(...ys))];
        for (let i = 1; i < 10; i++) {
          for (let j = 1; j < 10; j++) {
            const x = l + ((r - l) * i) / 10;
            const y = t + ((b - t) * j) / 10;
            if (r > l && b > t && inPoly(p, x, y) && !pins.some(({ xy }) => Math.abs(xy[0] - x) < 125 && Math.abs(xy[1] + 14 - y) < 62)) free.push([Math.hypot(x - (l + r) / 2, y - (t + b) / 2), x, y]);
          }
        }
      });
      free.sort((m, n) => m[0] - n[0]);
      if (free[0]) map += `<div class="lb" style="left:${free[0][1].toFixed()}px;top:${free[0][2].toFixed()}px">${a.clear ? 'Aufgehoben' : 'Warngebiet'}</div>`;
    }
    const shown = [];
    let dots = '';
    for (const { p, xy } of pins) {
      const tag = !shown.some((q) => Math.abs(q[0] - xy[0]) < 85 && Math.abs(q[1] - xy[1]) < 66);
      if (tag) shown.push(xy);
      dots = `<div class="pn ${p.kind === 'home' ? 'home ' : ''}${!p.at ? 'na' : p.at.inside ? 'in' : ''}" style="left:${xy[0].toFixed(1)}px;top:${xy[1].toFixed(1)}px"><i>${svg(p.kind)}</i>${tag ? `<span>${e(p.name)}</span>` : ''}</div>${dots}`; // Zuhause liegt obenauf
    }
    map += `${dots}<div class="at">© OpenStreetMap-Mitwirkende</div>`;
  }
  const hint = note || (area === null ? 'Das Gebiet ließ sich gerade nicht laden. Bitte Meldung und Radio beachten.' : '');
  const chars = steps.join('').length;
  return `<div class="shade full"${dark ? ' data-dark' : ''}><div class="wm" role="dialog" aria-modal="true" aria-label="${e(a.title)}" data-level="${level}" style="transform:scale(${scale});grid-template-rows:112px ${h}px ${foot}px">
<div class="c hd"><div class="ic${fine ? ' ok' : ''}">${svg(fine ? 'ok' : 'warn')}</div><div class="tt"><b>${e(title)}</b><span>${e(a.title)}${rim}</span></div><div class="clk"><b></b><span></span></div>${a.band ? '<button data-do="read">Gelesen</button>' : ''}<button data-do="close">${svg('x')}Schließen</button></div>
<div class="c mp">${map}${hint ? `<div class="nt">${e(hint)}</div>` : ''}</div>
<div class="sd">${steps.length ? `<div class="c do${chars > 420 || steps.length > 6 ? ' long' : chars > 170 || steps.length > 4 ? ' mid' : ''}"><h3>${area && !hit && !a.clear ? 'Was im Warngebiet gilt' : 'Was jetzt tun'}</h3><div>${steps.map((t) => `<p>${svg((STEP.find(([, r]) => r.test(t)) || ['dot'])[0])}${e(t)}</p>`).join('')}</div></div>` : ''}
<div class="c pl"><h3>Eure Orte</h3>${pl.map((p) => `<div class="rw">${svg(p.kind)}<div><b>${e(p.name)}</b>${p.here.length ? `<small>${e(p.here.join(', '))}</small>` : ''}</div>${p.at ? `<span class="bd${p.at.inside ? ' in' : ''}">${p.at.inside ? 'im Gebiet' : `${far(p.at.dist)} entfernt`}</span>` : ''}</div>`).join('')}</div></div>
<div class="c ft${foot > 132 ? ' long' : ''}"><div><h3>Meldung im Wortlaut <em>${e(meta)}</em></h3><section>${text.map((t) => `<p>${e(t)}</p>`).join('') || '<p>Kein weiterer Text.</p>'}</section></div>${code ? `<div class="cd">${code}Mehr am Handy</div>` : ''}</div></div></div>`;
}
