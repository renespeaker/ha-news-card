// Vorschau des Warnfensters mit ausgedachter Warnung: node test/preview-warnung.mjs  → docs/vorschau-warnung*.png
// Kartenkacheln kommen aus dem Ordner in TILE_CACHE (fehlende werden mit curl geladen).
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const CACHE = process.env.TILE_CACHE || '/tmp/ha-live-tiles';
mkdirSync(CACHE, { recursive: true });
const card = readFileSync('dist/ha-news-card.js', 'utf8');
const { CASE, OUT } = process.env; // eigene Fälle: CASE=datei.json [{ file, dark, home, zones, places, warning, geo }] OUT=ordner
const zones = { 'zone.home': ['Zuhause', 51, 10, ['person.tom', 'person.mia']], 'zone.schule': ['Grundschule', 51.004, 9.975], 'zone.kita': ['KiTa', 50.985, 10.012], 'zone.buero': ['Büro', 50.975, 9.985, ['person.anna']] };
const ring = (list) => ({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { fillColor: '#FB8C00' }, geometry: { type: 'Polygon', coordinates: [list.map(([x, y]) => [10 + x, 51 + y])] } }] });
const fire = { id: 'mow.beispiel-1', headline: 'Rauchwolke nach Großbrand in Lindenau', severity: 'Severe', sender: 'Leitstelle Musterstadt', sent: '2026-12-18T14:20:00+01:00', start: '2026-12-18T14:20:00+01:00', expires: '', web: 'https://example.com/warnung', description: 'In einem Gewerbebetrieb in Lindenau brennt eine Lagerhalle. Der Rauch zieht nach Nordwesten.<br/>Im markierten Gebiet kann es zu Geruchsbelästigung und Reizungen der Atemwege kommen. Die Feuerwehr ist im Einsatz.', recommended_actions: 'Schließen Sie Fenster und Türen.<br/>Schalten Sie Lüftung und Klimaanlage aus.<br/>Informieren Sie sich im Radio.<br/>Wählen Sie den Notruf 110 und 112 nur im Notfall.' };
const bomb = { ...fire, id: 'mow.beispiel-2', headline: 'Bombenentschärfung am Stadtwald', severity: 'Minor', expires: '2026-12-18T17:00:00+01:00', description: 'Bei Bauarbeiten wurde ein Blindgänger gefunden. Der markierte Bereich muss bis 15 Uhr verlassen werden.', recommended_actions: 'Verlassen Sie das markierte Gebiet.<br/>Umfahren Sie den Bereich weiträumig.' };
const cases = CASE ? JSON.parse(readFileSync(CASE, 'utf8')) : [
  { file: 'vorschau-warnung', zones, warning: fire, geo: ring([[-0.016, 0.006], [-0.007, 0.011], [0.006, 0.009], [0.014, 0.002], [0.019, -0.009], [0.012, -0.014], [0.002, -0.011], [-0.011, -0.006]]) },
  { file: 'vorschau-warnung-dunkel', dark: true, zones, warning: fire, geo: ring([[-0.016, 0.006], [-0.007, 0.011], [0.006, 0.009], [0.014, 0.002], [0.019, -0.009], [0.012, -0.014], [0.002, -0.011], [-0.011, -0.006]]) },
  { file: 'vorschau-warnung-fern', zones, warning: bomb, geo: ring([[-0.034, -0.006], [-0.026, -0.003], [-0.019, -0.008], [-0.022, -0.016], [-0.032, -0.015]]) },
];
const browser = await chromium.launch();
for (const c of cases) {
  const ctx = await browser.newContext({ viewport: c.size || { width: 1280, height: 1024 }, deviceScaleFactor: Number(process.env.DSF || 1), timezoneId: 'Europe/Berlin', locale: 'de-DE' });
  const page = await ctx.newPage();
  await page.clock.install({ time: new Date(c.now || '2026-12-18T14:32:00+01:00') });
  page.on('pageerror', (e) => console.log('Fehler:', e.message));
  await page.route('https://tile.openstreetmap.org/**', async (route) => {
    if (!(await route.request().allHeaders()).referer) { console.log('Fehler: Kachel ohne Referer, OpenStreetMap sperrt das'); process.exitCode = 1; }
    const [z, x, y] = new URL(route.request().url()).pathname.replace('.png', '').split('/').filter(Boolean);
    const f = `${CACHE}/osm-${z}-${x}-${y}.png`;
    if (!existsSync(f)) execFileSync('curl', ['-s', '-f', '-m', '20', '-A', 'ha-news-card-preview/0.1', '-o', f, route.request().url()]);
    await route.fulfill({ path: f, contentType: 'image/png' });
  });
  await page.route('https://karte.test/**', (r) => r.fulfill({ contentType: 'text/html', headers: { 'Referrer-Policy': 'no-referrer' }, /* wie Home Assistant */ body: '<!doctype html><body style="margin:0;background:#F2F4F6"><home-assistant></home-assistant>' }));
  await page.goto(`https://karte.test/${c.query || ''}`);
  await page.evaluate((c) => {
    localStorage.setItem('ha-news-card-orte', JSON.stringify({ places: Object.keys(c.zones), persons: null }));
    const states = { 'person.tom': { state: 'home', attributes: { friendly_name: 'Tom' } }, 'person.mia': { state: 'home', attributes: { friendly_name: 'Mia' } }, 'person.anna': { state: 'Büro', attributes: { friendly_name: 'Anna' } } };
    for (const [id, [friendly_name, latitude, longitude, persons = []]] of Object.entries(c.zones)) states[id] = { state: '0', attributes: { friendly_name, latitude, longitude, persons } };
    const w = 'binary_sensor.warnung_1';
    if (c.warning) states[w] = { state: 'on', attributes: { id: c.warning.id } };
    window.calls = [];
    document.querySelector('home-assistant').hass = {
      states, entities: { [w]: { platform: 'nina' } }, themes: { darkMode: !!c.dark }, config: {}, services: { nina: { get_details: {} }, ...(c.noMap ? {} : { rest_command: { nina_gebiet: {} } }) },
      callService: async (d, s, data) => {
        window.calls.push([d, s, data]);
        if (d === 'nina') return { response: { [w]: c.warning } };
        if (c.fail) throw new Error('aus');
        return { response: { status: 200, content: c.geo } };
      },
    };
  }, c);
  await page.addScriptTag({ content: card });
  await page.clock.runFor(1500);
  // So öffnen andere Karten das Fenster; mit „query“ über das Band.
  if (c.query) await page.locator('#ha-news-eilband .open').click();
  else await page.evaluate(() => window.dispatchEvent(new CustomEvent('ha-nina-warnung', { detail: { entity_id: 'binary_sensor.warnung_1' } })));
  await page.clock.runFor(1500);
  await page.waitForTimeout(400);
  const info = await page.evaluate(() => {
    const r = document.querySelector('#ha-news-eilband')?.shadowRoot;
    return r && { kopf: r.querySelector('.tt b, h2')?.textContent, geschnitten: [...r.querySelectorAll('.c:not(.mp),.tt span')].filter((x) => x.scrollHeight > x.clientHeight + 1).map((x) => x.className), scrollt: [...r.querySelectorAll('.do div,section')].filter((x) => x.scrollHeight > x.clientHeight + 1).map((x) => `${x.scrollHeight}/${x.clientHeight}`), calls: window.calls.length };
  });
  await page.screenshot({ path: `${OUT || 'docs'}/${c.file}.png` });
  console.log(c.file, JSON.stringify(info));
  await ctx.close();
}
await browser.close();
