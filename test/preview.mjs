// Vorschau-Bilder mit ausgedachten Meldungen: node test/preview.mjs  → docs/vorschau*.png
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { STATES, CONFIG, NOW } from './fixture.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const card = readFileSync('dist/ha-news-card.js', 'utf8');
const { CASE, OUT } = process.env; // eigene Daten: CASE=datei.json (states, config, now) OUT=ordner
const own = CASE ? JSON.parse(readFileSync(CASE, 'utf8')) : null;
const data = own || { states: STATES, config: CONFIG, now: NOW.getTime() };
const dir = OUT || 'docs';
const DAY = own ? 0 : 3 * 3600000; // Aufnahmezeit nach dem Morgenmodus
const shots = [
  [`${dir}/vorschau.png`, false, null, DAY],
  [`${dir}/vorschau-morgen.png`, false, null, 0],
  [`${dir}/vorschau-morgen-live.png`, false, '[data-tv="0"]', 0],
  [`${dir}/vorschau-dunkel.png`, true, null, 0],
  [`${dir}/vorschau-meldung.png`, false, '.lead', DAY],
  [`${dir}/vorschau-live.png`, false, '[data-tv="0"]', DAY],
];
// Probe mit langen Texten wie an echten Tagen: nichts darf ineinanderlaufen. Bilder nur mit LANG_OUT=ordner.
const long = JSON.parse(JSON.stringify(data.states));
for (const x of Object.values(long)) x.attributes.entries.forEach((m, n) => {
  if (n % 4 !== 3) m.title = `${m.title}: Stadtrat stellt die Pläne für das Frühjahr vor`;
  m.summary = `${m.summary} Die Verwaltung rechnet mit einem Beginn im Mai, Anwohnerinnen und Anwohner können ihre Hinweise bis Ende April einreichen. Danach entscheidet der Ausschuss.`;
});
if (!own) for (const [name, click, later, drop] of [['tag', null, DAY], ['live', '[data-tv="0"]', DAY], ['morgen', null, 0], ['morgen-live', '[data-tv="0"]', 0], ['tag-ohne-strecke', null, DAY, true], ['morgen-ohne-strecke', null, 0, true]]) {
  const states = JSON.parse(JSON.stringify(long));
  if (drop) for (const x of Object.values(states)) x.attributes.entries = x.attributes.entries.filter((m) => !/gesperrt|Linie|Baustelle/.test(m.title));
  shots.push([`lang-${name}`, false, click, later, states]);
}
const art = (a, b) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 430 262" preserveAspectRatio="xMidYMid slice"><rect width="430" height="262" fill="#${b}"/><circle cx="330" cy="70" r="30" fill="#fff" opacity=".7"/><path d="M0 190 110 110l80 60 90-80 150 110v62H0z" fill="#${a}" opacity=".55"/><path d="M0 225q110-50 215-15t215-10v62H0z" fill="#${a}"/></svg>`;
const browser = await chromium.launch();
for (const [file, dark, click, later, probe] of shots) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1024 }, deviceScaleFactor: Number(process.env.DSF || 1), timezoneId: 'Europe/Berlin', locale: 'de-DE' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('Fehler:', e.message));
  page.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load/.test(m.text()) && console.log('Browser:', m.text()));
  await page.route('https://bilder.test/**', (r) => {
    const [a, b] = new URL(r.request().url()).pathname.slice(1, -4).split('-');
    return r.fulfill({ contentType: 'image/svg+xml', body: art(a, b) });
  });
  await page.route('https://www.youtube.com/**', (r) => r.fulfill({ contentType: 'text/html', body: `<body style="margin:0">${art('3E5C76', 'C9D6DF')}` }));
  await page.route('https://karte.test/', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:0"><div id="w" style="width:1280px;height:1024px"></div>' }));
  await page.goto('https://karte.test/'); // eigene Adresse, sonst gibt es kein localStorage
  await page.addScriptTag({ content: card });
  await page.evaluate(({ states, config, now, dark }) => {
    const el = document.createElement('ha-news-card');
    el.setConfig({ ...config, height: '1024px' });
    el._now = () => new Date(now);
    document.getElementById('w').appendChild(el);
    // Zuerst ohne die jüngste Meldung zeigen, der Abruf bringt sie: So entsteht die Marke „Neu“.
    const before = JSON.parse(JSON.stringify(states));
    const id = [].concat(config.region).at(1);
    const s = before[id.entity || id];
    if (s) s.attributes.entries.shift();
    const hass = (st) => ({ states: st, themes: { darkMode: dark }, callService: async (...a) => { (window.calls ||= []).push(a); await new Promise((r) => setTimeout(r, 200)); if (window.fail) throw new Error('aus'); el.hass = hass(states); } });
    el.hass = hass(before);
  }, { ...data, states: probe || data.states, now: data.now + later, dark });
  await page.waitForTimeout(1500);
  if (click) {
    await page.locator(click).first().click();
    await page.waitForTimeout(300);
  }
  const over = await page.evaluate(() => [...document.querySelector('ha-news-card').shadowRoot.querySelectorAll('.c,button,.list,.reg,.side,.two,.day,.watch,.way')].filter((e) => e.scrollHeight > e.clientHeight + 1).map((e) => `${e.className} ${e.scrollHeight}/${e.clientHeight}: ${e.textContent.slice(0, 40)}`));
  if (over.length) console.log(`${file}: abgeschnitten`, over);
  if (process.env.CHECK) {
    const label = () => page.evaluate(() => document.querySelector('ha-news-card').shadowRoot.getElementById('again').textContent);
    const log = [await label()];
    await page.locator('#again').click();
    log.push(await label());
    await page.waitForTimeout(900);
    log.push(await label());
    await page.evaluate(() => { window.fail = true; });
    await page.locator('#again').click();
    await page.waitForTimeout(300);
    log.push(await label());
    console.log(log, JSON.stringify(await page.evaluate(() => window.calls)));
    break;
  }
  if (!probe) await page.screenshot({ path: file });
  else if (process.env.LANG_OUT) await page.screenshot({ path: `${process.env.LANG_OUT}/${file}.png` });
  await ctx.close();
  console.log(file);
}
await browser.close();
