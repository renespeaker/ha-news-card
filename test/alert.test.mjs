import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alertMeta, ninaSensors, pickAlerts, readBreaking, readStand, readWarning } from '../src/alert.js';

const NOW = new Date(2026, 9, 21, 12, 0).getTime();
const warn = (o) => readWarning({ headline: 'Sturmböen', severity: 'Severe', ...o }, NOW);

test('NINA: schwer und extrem ja, mäßig, Entwarnung und Abgelaufenes nein', () => {
  assert.equal(warn().rank, 3);
  assert.equal(warn({ severity: 'extreme' }).rank, 4);
  assert.equal(warn({ severity: 'Moderate' }), null);
  assert.equal(warn({ severity: 'Minor' }), null);
  assert.equal(warn({ headline: 'Entwarnung: Bombenfund' }), null);
  assert.equal(warn({ expires: '2026-10-21T08:00:00+02:00' }), null);
});

test('NINA: ohne Einzelheiten wird trotzdem gewarnt', () => {
  const a = readWarning({ id: 'mow.1' }, NOW);
  assert.equal(a.title, 'Amtliche Warnung');
  assert.notEqual(a.id, readWarning({ id: 'mow.2' }, NOW).id);
});

test('NINA: HTML wird Text, fremde Adressen fallen weg', () => {
  const a = warn({ description: 'Bis 100 km/h<br/>an der See', web: 'javascript:alert(1)' });
  assert.equal(a.text, 'Bis 100 km/h an der See');
  assert.equal(a.link, null);
});

test('NINA: nur aktive Warnsensoren der Integration', () => {
  const hass = {
    entities: { 'binary_sensor.a': { platform: 'nina' }, 'binary_sensor.b': { platform: 'nina' }, 'binary_sensor.c': { platform: 'mqtt' } },
    states: { 'binary_sensor.a': { state: 'on' }, 'binary_sensor.b': { state: 'off' }, 'binary_sensor.c': { state: 'on' } },
  };
  assert.deepEqual(ninaSensors(hass), ['binary_sensor.a']);
});

const news = (date) => ({ states: { 'sensor.news_eilmeldung': { state: '1', attributes: { breakingNews: [{ id: 'x', headline: 'Kanzler tritt zurück', text: 'Kurz ', url: '/eilmeldung/eilmeldung-1.html', date }] } } } });

test('Eilmeldung aus dem Sensor, nach drei Stunden vorbei', () => {
  const [a] = readBreaking(news('Stand: 21.10.2026 11:25 Uhr'), NOW);
  assert.equal(a.link, 'https://www.tagesschau.de/eilmeldung/eilmeldung-1.html');
  assert.equal(alertMeta(a, NOW), 'Tagesschau · 11:25 Uhr');
  assert.equal(readBreaking(news('Stand: 21.10.2026 08:25 Uhr'), NOW).length, 0);
  assert.equal(readBreaking(news(undefined), NOW).length, 1);
  assert.equal(readStand('Quatsch'), null);
});

test('Keine Eilmeldung: Sensor auf 0, nicht erreichbar oder nicht angelegt', () => {
  assert.deepEqual(readBreaking({ states: { 'sensor.news_eilmeldung': { state: '0', attributes: {} } } }, NOW), []);
  assert.deepEqual(readBreaking({ states: { 'sensor.news_eilmeldung': { state: 'unavailable', attributes: {} } } }, NOW), []);
  assert.deepEqual(readBreaking({ states: {} }, NOW), []);
});

test('Eilmeldung aus Eilwacht', () => {
  const hass = {
    entities: { 'binary_sensor.e': { platform: 'eilwacht', translation_key: 'breaking_active' } },
    states: { 'binary_sensor.e': { state: 'on', last_changed: new Date(NOW - 60000).toISOString(), attributes: { titles: ['Eins'], urls: ['https://www.tagesschau.de/1'] } } },
  };
  assert.equal(readBreaking(hass, NOW)[0].title, 'Eins');
});

test('Schwerstes zuerst, Gelesenes bleibt zwölf Stunden weg, Doppeltes einmal', () => {
  const a = warn();
  const b = warn({ headline: 'Orkan', severity: 'Extreme' });
  assert.deepEqual(pickAlerts([a, b, a], {}, NOW).map((x) => x.title), ['Orkan', 'Sturmböen']);
  assert.deepEqual(pickAlerts([a, b], { [b.id]: NOW - 3600000 }, NOW).map((x) => x.title), ['Sturmböen']);
  assert.equal(pickAlerts([b], { [b.id]: NOW - 13 * 3600000 }, NOW).length, 1);
});
