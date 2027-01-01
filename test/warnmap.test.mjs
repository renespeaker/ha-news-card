import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answer, far, fit, locate, paragraphs, readArea, readPlaces, readSteps, smooth, warnWindow } from '../src/warnmap.js';
import { readWarning } from '../src/alert.js';

const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
const feat = (geometry, fillColor = '#FB8C00') => ({ type: 'Feature', properties: { fillColor }, geometry });
const coll = (...features) => ({ type: 'FeatureCollection', features });

test('Gebiet: Polygon, MultiPolygon und Text, Unbrauchbares wird null', () => {
  assert.equal(readArea(coll(feat({ type: 'Polygon', coordinates: [box(9, 50, 11, 52)] }))).length, 1);
  assert.equal(readArea(JSON.stringify(coll(feat({ type: 'MultiPolygon', coordinates: [[box(0, 0, 1, 1)], [box(2, 2, 3, 3)]] })))).length, 2);
  for (const bad of [null, undefined, '<html>', {}, coll(), coll(feat({ type: 'Point', coordinates: [1, 2] })), coll(feat({ type: 'Polygon', coordinates: [[['a', 1]]] }))]) assert.equal(readArea(bad), null);
});

test('Gebiet: aufgehobene Teile zählen nur, wenn alles aufgehoben ist', () => {
  const gone = feat({ type: 'Polygon', coordinates: [box(0, 0, 1, 1)] }, '#c4c4c4');
  assert.equal(readArea(coll(gone, feat({ type: 'Polygon', coordinates: [box(9, 50, 11, 52)] }))).length, 1);
  assert.equal(readArea(coll(gone)).length, 1);
});

test('Liegt ein Ort im Gebiet? Loch und Entfernung', () => {
  const area = [[box(9, 50, 11, 52), box(9.9, 50.9, 10.1, 51.1)]];
  assert.equal(locate(area, { lat: 51.5, lon: 10 }).inside, true);
  assert.equal(locate(area, { lat: 51, lon: 10 }).inside, false);
  const out = locate(area, { lat: 52.01, lon: 10 });
  assert.ok(!out.inside && Math.abs(out.dist - 1112) < 5);
  assert.deepEqual([12, 640, 1620, 12400].map(far), ['50 m', '650 m', '1,6 km', '12 km']);
});

test('Ausschnitt: zu großes Gebiet gibt null', () => {
  assert.equal(fit([[5, 47], [15, 55]], 860, 712, 10), null);
  assert.ok(fit([[10, 51], [10.02, 51.02]], 860, 712, 10).zoom > 10);
});

test('Umrandung: runde Ecken, neben einem Ort fast spitz, doppelte Punkte stören nicht', () => {
  const sq = [[0, 0], [200, 0], [200, 200], [0, 200], [0, 0]];
  assert.match(smooth(sq), /^M0\.0 34\.0Q0\.0 0\.0 34\.0 0\.0L/);
  assert.equal(smooth(sq).match(/Q/g).length, 4);
  assert.match(smooth(sq, [[10, 10]]), /^M0\.0 6\.0Q/);
  assert.ok(!/NaN|Infinity/.test(smooth([[1, 1], [1, 1], [1, 1]]) + smooth([[0, 0], [0, 0], [5, 0], [5, 5]])));
});

test('Verhaltenshinweise: Umbrüche im Satz, Aufzählung, Wetterdienst mit Semikolon', () => {
  assert.deepEqual(readSteps('Informieren Sie sich, z.B. im Radio.<br/>- Das Wasser kann nach Chlor<br/>riechen.<br/><br/>- Abkochen.').steps, ['Informieren Sie sich, z.B. im Radio', 'Das Wasser kann nach Chlor riechen', 'Abkochen']);
  const d = readSteps('Gefahr durch: Äste; Dachziegel.<br/>Handlungsempfehlungen:<br/>Abstand halten (z.B. von Bäumen); alle Fenster schließen');
  assert.deepEqual(d.steps, ['Abstand halten (z.B. von Bäumen)', 'Alle Fenster schließen']);
  assert.equal(d.danger, 'Gefahr durch: Äste; Dachziegel.');
  assert.deepEqual(readSteps('Gefahr durch Wind. Handlungsempfehlungen: Drinnen bleiben; Fenster zu').steps, ['Drinnen bleiben', 'Fenster zu']);
  assert.deepEqual(readSteps(''), { steps: [], danger: '' });
  assert.deepEqual(paragraphs('Eins &amp;<br/>zwei.<br/><br/>Drei'), ['Eins & zwei.', 'Drei']);
});

const hass = {
  config: { latitude: 51, longitude: 10 },
  states: {
    'zone.home': { attributes: { latitude: 51, longitude: 10, persons: ['person.tom', 'person.mia'] } },
    'zone.schule': { attributes: { latitude: 51.1, longitude: 10, friendly_name: 'Grundschule', persons: [] } },
    'person.tom': { attributes: { friendly_name: 'Tom' } },
    'person.mia': { attributes: { friendly_name: 'Mia' } },
  },
};

test('Orte: Zuhause zuerst und einmal, fehlende Zonen fallen weg, Personen auswählbar', () => {
  const p = readPlaces(hass, ['zone.schule', 'zone.home', 'zone.weg', { zone: 'zone.schule', name: 'Turnhalle' }]);
  assert.deepEqual(p.map((x) => [x.name, x.kind, x.here.join()]), [['Zuhause', 'home', 'Tom,Mia'], ['Grundschule', 'school', ''], ['Turnhalle', 'pin', '']]);
  assert.deepEqual(readPlaces(hass, [], ['person.tom'])[0].here, ['Tom']);
  assert.deepEqual(readPlaces({ config: hass.config, states: {} }, null, null).map((x) => x.lat), [51]);
});

test('Antwort in der Kopfzeile', () => {
  const at = (...n) => [['zone.home', 'Zuhause'], ['zone.a', 'Schule'], ['zone.b', 'KiTa']].map(([id, name]) => ({ id, name, at: { inside: n.includes(name) } }));
  assert.equal(answer(at('Zuhause', 'Schule')), 'Euer Haus liegt im Warngebiet');
  assert.equal(answer(at('Schule', 'KiTa')), 'Schule und KiTa liegen im Warngebiet, euer Haus nicht');
  assert.equal(answer(at('KiTa')), 'KiTa liegt im Warngebiet, euer Haus nicht');
  assert.equal(answer(at()), 'Euer Haus liegt nicht im Warngebiet');
  assert.equal(answer(at('Zuhause'), true), 'Entwarnung');
});

test('Fenster: ohne Gebiet keine Entwarnung behaupten, fremder Text bleibt Text', () => {
  const e = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const a = readWarning({ id: 'mow.1', headline: 'A &lt;img src=x&gt;', severity: 'Minor', description: '&lt;script&gt;', recommended_actions: '' }, 0, true);
  for (const area of [null, undefined]) {
    const html = warnWindow(a, area, readPlaces(hass, []), { e, meta: 'x' });
    assert.ok(!/nicht im Warngebiet|entfernt|im Gebiet<|class="ic ok"/.test(html));
    assert.ok(!/<img src=x|<script/.test(html));
  }
});

test('Kartenkacheln: jede schickt den Referer, sonst sperrt OpenStreetMap', () => {
  const a = readWarning({ id: 'mow.1', headline: 'A', severity: 'Minor', description: '', recommended_actions: '' }, 0, true);
  const html = warnWindow(a, readArea(coll(feat({ type: 'Polygon', coordinates: [box(9.9, 50.9, 10.1, 51.1)] }))), readPlaces(hass, []), { e: String, meta: 'x' });
  const tiles = html.match(/<img[^>]*tile\.openstreetmap[^>]*>/g);
  assert.ok(tiles.length > 3 && tiles.every((t) => t.includes('referrerpolicy="strict-origin-when-cross-origin"')));
});

test('Leichte Warnung und Entwarnung nur auf Wunsch', () => {
  assert.equal(readWarning({ id: '1', headline: 'Trinkwasser', severity: 'Minor' }, 0), null);
  assert.equal(readWarning({ id: '1', headline: 'Trinkwasser', severity: 'Minor' }, 0, true).band, false);
  assert.equal(readWarning({ id: '1', headline: 'Entwarnung: Brand', severity: 'Severe' }, 0, true).clear, true);
});
