import test from 'node:test';
import assert from 'node:assert/strict';
import { plain, when, readEntry, similar, unique, isWay, isHarsh, region, tops, readMorning, isMorning, headlines, ago, readFeeds, collect, remember, isNew, readLive, liveUrl } from '../src/logic.js';
import { STATES, NOW } from './fixture.mjs';

const now = NOW.getTime();
const it = (title, o = {}) => ({ title, text: '', paid: '', link: title, image: null, t: now, source: 'A', order: 0, ...o });

test('HTML wird zu Text, ohne neue Tags entstehen zu lassen', () => {
  assert.equal(plain('<img src="a.jpg"/> Brötchen &amp; Kaffee<br>um&nbsp;7'), 'Brötchen & Kaffee um 7');
  assert.equal(plain('&#8222;Hallo&#x201C;'), '„Hallo“');
  assert.equal(plain('&lt;b&gt;'), '<b>');
  assert.equal(plain(null), '');
});

test('Zeitangaben mit und ohne Doppelpunkt', () => {
  const t = Date.UTC(2026, 11, 22, 18, 19);
  assert.equal(when('2026-12-22T19:19:00+0100'), t);
  assert.equal(when('Tue, 22 Dec 2026 19:19:00 +0100'), t);
  assert.equal(when('quatsch'), null);
});

test('Eintrag: Bezahlschild, Polizeikürzel, Vorspann und Ersatzbild', () => {
  const a = readEntry({ title: '[MT+] Neues Bad', summary: 'Text', image: 'https://www.home-assistant.io/images/favicon-192x192-full.png', link: 'javascript:alert(1)' }, 'X');
  assert.deepEqual([a.title, a.paid, a.image, a.link], ['Neues Bad', 'MT+', null, '']);
  const b = readEntry({ title: 'POL-XY: POL-XY: Fahrradkontrollen an Schulen', summary: 'Musterstadt (ots) - Am Dienstag wurde ...' }, 'X');
  assert.deepEqual([b.title, b.text], ['Fahrradkontrollen an Schulen', 'Am Dienstag wurde …']);
  assert.equal(readEntry({ title: '' }, 'X'), null);
});

test('Doppelte Meldungen, auch bei laufender Nummer', () => {
  assert.ok(similar('Brücken-Update Nr. 12', 'Brücken-Update Nr. 11'));
  assert.ok(!similar('Bäckerei schließt', 'Bäckerei öffnet'));
  assert.equal(unique([it('Brücken-Update Nr. 12'), it('Brücken-Update Nr. 11')]).length, 1);
});

test('Für unterwegs: trifft Verkehr, nicht ähnlich klingende Wörter', () => {
  for (const t of ['Flussbrücke an Silvester zeitweise gesperrt', 'Ab Montag fahren die Stadtbahnen zur Messe', 'Linie 2 fährt wieder', 'Stau auf der A999', 'Neuer S9-Haltepunkt am Zoo', 'Hauptstraße für den Busverkehr freigegeben']) assert.ok(isWay(it(t)), t);
  for (const t of ['Konzert im Brückenforum', 'Tipps für den Brückentag', 'Unbekannter entwendet Geldbörse in Rosenbusch', 'Buschdorf feiert', 'Business-Frühstück', 'Staubsauger im Test', 'Zugabe für das Publikum']) assert.ok(!isWay(it(t)), t);
  assert.ok(isWay(it('Fähre fällt aus'), ['Fähre']));
});

test('Harte Meldungen', () => {
  assert.ok(isHarsh(it('Mordkommission ermittelt')));
  assert.ok(isHarsh(it('Prozess', { text: 'wegen Totschlags' })));
  assert.ok(!isHarsh(it('Bäckerei öffnet')));
});

test('Region: 8 Meldungen, davon höchstens 3 für unterwegs, Aufmacher mit Bild', () => {
  const items = [
    ...[1, 2, 3, 4].map((n) => it(`Brücke ${'abcd'[n - 1]}straße gesperrt`, { t: now - n })),
    ...['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta'].map((n, i) => it(n, { t: now - i * 3600000, image: n === 'Gamma' ? 'https://b/x.jpg' : null })),
  ];
  const r = region(items, { now });
  assert.equal(r.road.length, 3);
  assert.equal(r.lead.title, 'Gamma');
  assert.equal(r.road.length + 1 + r.list.length, 8);
  assert.equal(new Set([...r.road, r.lead, ...r.list]).size, 8);
});

test('Unterwegs: Sperrung steht vor neuerer Meldung ohne Behinderung', () => {
  const r = region([it('Linie 2 fährt wieder bis zur Messe'), it('Flussbrücke gesperrt', { t: now - 5 * 3600000 })], { now });
  assert.equal(r.road[0].title, 'Flussbrücke gesperrt');
});

test('Region: Nähe schlägt etwas ältere Meldung, alte Verkehrsmeldung fällt heraus', () => {
  const r = region([it('Fest in Weitweg', { image: 'https://b/1' }), it('Fest in Lindenau', { t: now - 10 * 3600000, image: 'https://b/2' }), it('Brücke gesperrt', { t: now - 80 * 3600000 })], { now, near: ['lindenau'] });
  assert.equal(r.lead.title, 'Fest in Lindenau');
  assert.equal(r.road.length, 0);
  assert.deepEqual(region([], { now }), { road: [], lead: null, list: [] });
});

test('Top-Meldungen: Reihenfolge des Feeds, Quellen im Wechsel, nichts doppelt', () => {
  const a = (title, order, o) => it(title, { order, entity: 'a', ...o });
  const b = (title, order, o) => it(title, { order, entity: 'b', ...o });
  const t = (list, o) => tops(list, { now, ...o }).map((i) => i.title);
  assert.deepEqual(t([a('Eins', 0, { t: now - 5 * 3600000 }), a('Zwei', 1), a('Drei', 2), b('Vier', 0), b('Eins', 1)]), ['Eins', 'Vier', 'Zwei', 'Drei']);
  assert.deepEqual(t([a('uralt', 0, { t: now - 90 * 3600000 }), a('frisch', 1)]), ['frisch']);
  assert.deepEqual(t([a('uralt', 0, { t: now - 90 * 3600000 })]), ['uralt']);
  assert.deepEqual(t([a('Eins', 0), a('Zwei', 1)], { not: [it('Eins')] }), ['Zwei']);
  assert.equal(t(['A', 'B', 'C', 'D', 'E', 'F'].map((x, n) => a(x, n))).length, 5);
});

test('Unterwegs: nur die letzten 24 Stunden, einstellbar', () => {
  const old = [it('Brücke gesperrt', { t: now - 30 * 3600000 })];
  assert.equal(region(old, { now }).road.length, 0);
  assert.equal(region(old, { now, wayHours: 48 }).road.length, 1);
});

test('Region: Randorte und Bezahlartikel rutschen nach hinten', () => {
  const h = 3600000;
  const r = region([it('Wildblumen in Fernstadt'), it('Neues Museum', { paid: 'MT+', t: now - h }), it('Chor sucht Stimmen', { t: now - 6 * h }), it('Fest in Lindenau', { t: now - 20 * h })], { now, near: ['Lindenau'], far: ['Fernstadt'] });
  assert.deepEqual([r.lead, ...r.list].map((i) => i.title), ['Fest in Lindenau', 'Chor sucht Stimmen', 'Neues Museum', 'Wildblumen in Fernstadt']);
  assert.equal(unique([it('Fest am Fluss', { paid: 'MT+', text: 'x' }), it('Fest am Fluss', { text: 'y', link: 'z' })])[0].paid, '');
});

test('Morgenmodus: Uhrzeiten und fünf Schlagzeilen', () => {
  const m = readMorning('06:00-09:00');
  const at = (h, min) => isMorning(m, new Date(2026, 2, 11, h, min));
  assert.deepEqual([at(5, 59), at(6, 0), at(8, 59), at(9, 0)], [false, true, true, false]);
  assert.equal(isMorning(readMorning(false), new Date()), false);
  assert.throws(() => readMorning('9-6'), /morning/);
  assert.throws(() => readMorning('09:00-06:00'), /morning/);
  const r = ['a', 'b', 'c', 'd'].map((x) => it(x));
  assert.deepEqual(headlines(r, [[it('D')], [it('W')]]).map((i) => i.title), ['a', 'b', 'c', 'D', 'W']);
  assert.equal(headlines(r.slice(0, 1), [[], [it('W')]]).length, 2);
});

test('Podcast: angehängtes Video lesen, anderes nicht', () => {
  const links = [{ type: 'text/html', href: 'https://a.test/' }, { type: 'video/mp4', href: 'https://a.test/v.mp4', rel: 'enclosure' }];
  assert.equal(readEntry({ title: 'x', links }, 'X').media, 'https://a.test/v.mp4');
  assert.equal(readEntry({ title: 'x', links: [{ type: 'video/mp4', href: 'javascript:1' }] }, 'X').media, undefined);
  assert.equal(readEntry({ title: 'Karibik - Kriegsschiff liegt weiter vor der Insel', link: 'https://www.deutschlandfunk.de/x' }, 'X').title, 'Kriegsschiff liegt weiter vor der Insel');
});

test('Alter', () => {
  const n = new Date(2026, 2, 11, 7, 5).getTime();
  const t = (...a) => ago(new Date(2026, 2, ...a).getTime(), n);
  assert.equal(t(11, 6, 53), 'vor 12 min');
  assert.equal(t(11, 5, 0), 'heute 05:00');
  assert.equal(t(10, 23, 50), 'gestern 23:50');
  assert.equal(t(9, 15, 18), 'Montag 15:18');
  assert.equal(t(1, 9, 0), '1.3.');
  assert.equal(ago(null, n), '');
});

test('Feeds lesen und fehlende melden', () => {
  assert.deepEqual(readFeeds('sensor.a', 'region'), [{ entity: 'sensor.a', name: '' }]);
  assert.throws(() => readFeeds([{ name: 'x' }], 'region'), /region/);
  const r = collect(STATES, readFeeds(['sensor.news_zeitung', { entity: 'sensor.fehlt', name: 'Fehlt' }], 'region'));
  assert.deepEqual(r.down, ['Fehlt']);
  assert.equal(r.items.length, 4);
  assert.equal(collect(STATES, readFeeds('sensor.news_zeitung', 'region'), { quiet: false, hide: ['Hallenbad'] }).items.length, 4);
});

test('Neu ist nur, was nach dem ersten Blick auf einen Feed dazukommt', () => {
  const a = it('alt', { entity: 'sensor.a' });
  const b = it('frisch', { entity: 'sensor.a' });
  const c = it('anderer Feed', { entity: 'sensor.b' });
  const m1 = remember(null, [a], now);
  assert.ok(!isNew(m1, a, now));
  assert.equal(remember(m1, [a], now + 1000), m1);
  const m2 = remember(m1, [a, b, c], now + 1000);
  assert.deepEqual([a, b, c].map((x) => isNew(m2, x, now + 2000)), [false, true, false]);
  assert.ok(!isNew(m2, b, now + 1000 + 3600000));
  assert.ok(!isNew(m2, b, now + 3000, now + 2000));
  // Ein Feed, der kurz ausfällt, macht seine Meldungen nicht neu; nach einer Woche wird aufgeräumt.
  assert.ok(!isNew(remember(remember(m2, [], now + 2000), [a], now + 3000), a, now + 3000));
  assert.deepEqual(remember(m2, [], now + 8 * 86400000).first, {});
  assert.ok(!isNew(remember('kaputt', [a], now), a, now));
});

test('Google News: Quelle aus dem Titel nehmen, wiederholten Kurztext weglassen', () => {
  const g = (title) => readEntry({ title, link: 'https://news.google.com/rss/articles/abc?oc=5', summary: '<a href="https://news.google.com/x">Fest am Fluss</a>&nbsp;<font>Radio Musterstadt</font>' }, 'Radio');
  assert.deepEqual([g('Fest am Fluss - Radio Musterstadt / Kreis').title, g('Fest am Fluss - Radio Musterstadt').text], ['Fest am Fluss', '']);
  assert.equal(g('Schwert an Schule? - Polizei gibt Entwarnung - Radio Musterstadt').title, 'Schwert an Schule? - Polizei gibt Entwarnung');
  assert.equal(readEntry({ title: 'A - B', link: 'https://zeitung.test/1' }, 'X').title, 'A - B');
  const [one] = unique([it('Flussbrücke gesperrt'), it('Flussbrücke gesperrt', { text: 'Bis Montag', link: 'b' })]);
  assert.equal(one.text, 'Bis Montag');
});

test('Riesige Bilder kleiner anfordern', () => {
  const img = (image) => readEntry({ title: 'x', image }, 'X').image;
  assert.equal(img('https://b.test/a.jpg?w=4000&q=75'), 'https://b.test/a.jpg?w=1000&q=75');
  assert.equal(img('https://b.test/a.jpg?w=800'), 'https://b.test/a.jpg?w=800');
});

test('Livesender: Kanal oder Video, Unsinn wird abgelehnt', () => {
  const channel = `UC${'a'.repeat(22)}`;
  assert.deepEqual(readLive(undefined), []);
  const [a, b] = readLive([{ name: 'Sender', channel }, { name: 'Fest', video: 'abcdefghijk' }]);
  const u = new URL(liveUrl(a, 'http://ha.test:8123'));
  assert.equal(u.pathname, '/embed/live_stream');
  assert.deepEqual(['channel', 'mute', 'autoplay', 'origin'].map((k) => u.searchParams.get(k)), [channel, '1', '1', 'http://ha.test:8123']);
  assert.equal(u.searchParams.has('cc_load_policy'), false);
  assert.match(liveUrl(a, 'x', true), /cc_load_policy=1/);
  assert.equal(new URL(liveUrl(b, 'x')).pathname, '/embed/abcdefghijk');
  assert.throws(() => readLive([{ name: 'X', channel: 'https://youtube.com/@x' }]), /channel/);
  assert.throws(() => readLive([{ channel }]), /name/);
});
