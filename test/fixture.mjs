// Ausgedachte Meldungen im Format von Feedparser.
export const NOW = new Date('2026-03-11T07:05:00+01:00');
const at = (h) => new Date(NOW - h * 3600000).toISOString();
const pic = (a, b) => `https://bilder.test/${a}-${b}.svg`;
const e = (title, summary, h, image) => ({ title, summary, link: `https://zeitung.test/${encodeURIComponent(title)}`, published: at(h), ...(image ? { image } : {}) });
const s = (name, entries) => ({ state: String(entries.length), attributes: { friendly_name: name, entries } });
export const STATES = {
  'sensor.news_zeitung': s('Musterstädter Tageblatt', [
    e('Stadtteil Lindenau: Kita-Kinder pflanzen 200 Sträucher am Dorfplatz', '<img src="x.jpg"/>Die neuen Hecken sollen Regenwasser speichern und im Sommer Schatten spenden. Im Herbst folgen noch 20 Bäume.', 15, pic('6FA58B', 'DCE9D5')),
    e('[MT+] Hallenbad öffnet nach zwei Jahren Umbau wieder', 'Das Lehrbecken ist größer geworden, die Eintrittspreise steigen leicht.', 13, pic('5B8DB0', 'D5E3EE')),
    e('Wochenmarkt zieht für drei Wochen auf den Schlossplatz', 'Grund sind Arbeiten am Pflaster des Marktplatzes.', 17, pic('B98B5B', 'EFE2D0')),
    e('[MT+] Bäckerei in der Lindenallee sucht Nachfolge', 'Nach 40 Jahren möchte die Inhaberin den Laden in gute Hände geben.', 20, pic('A0785A', 'EADBCB')),
    e('Mordprozess am Landgericht beginnt', 'Wird wegen quiet nicht gezeigt.', 12),
  ]),
  'sensor.news_stadt': s('Stadt Musterstadt', [
    e('Flussbrücke am Wochenende gesperrt', 'Von Samstag, 6 Uhr, bis Sonntag, 20 Uhr, kommen nur Fußgänger und Fahrräder hinüber.', 14),
    e('Linie 2 fährt ab Montag wieder bis zur Universität', 'Die Gleise am Nordpark sind erneuert, der Ersatzverkehr endet am Sonntagabend.', 20),
    e('Baustelle in der Bahnhofstraße dauert zwei Wochen länger', 'Eine Spur je Richtung bleibt frei.', 19),
    e('Schwimmkurse für Kinder: Anmeldung startet am Montag', 'Es gibt 120 Plätze in drei Bädern.', 21),
    e('Neue Bänke für den Stadtpark', 'Die Wege werden gleich mit ausgebessert.', 22),
    e('Stadtbücherei verleiht jetzt auch Werkzeug', 'Bohrmaschine, Stichsäge und Co. gibt es mit dem normalen Ausweis.', 18),
  ]),
  'sensor.news_deutschland': s('Nachrichtendienst', [e('Bundestag berät über neues Gesetz zum Bahnnetz', 'Strecken sollen schneller saniert werden. Die Abstimmung ist für Freitag geplant.', 2, pic('7A7F8C', 'E1E3E8')),
    e('Mehr Geld für Schulsanierung beschlossen', 'Die Länder können die Mittel ab Sommer abrufen.', 3, pic('8C7A6B', 'EDE4DA')),
    e('Bahn testet leisere Güterzüge', 'Der Versuch läuft bis zum Herbst.', 4),
    e('Frühling kommt mit bis zu 18 Grad', 'Zum Wochenende wird es wechselhaft.', 5),
    e('Zahl der Radwege wächst weiter', 'Vorn liegen die Städte im Norden.', 6)]),
  'sensor.news_welt': s('Nachrichtendienst', [e('Staaten einigen sich auf Schutzgebiet im Südpazifik', 'Das Gebiet ist etwa so groß wie Spanien. Fischerei ist dort künftig verboten.', 5, pic('3F7F93', 'CFE3E8')),
    e('Raumsonde schickt erste Bilder vom Eismond', 'Die Auswertung dauert mehrere Wochen.', 6, pic('4B4F72', 'D9DAE8')),
    e('Klimakonferenz einigt sich auf Zeitplan', 'Nächstes Treffen ist im November.', 7)]),
  'sensor.news_kurz': s('Kurzvideo', [{ title: 'Nachrichten in 100 Sekunden', published: at(0.5), links: [{ rel: 'enclosure', type: 'video/mp4', href: 'https://video.test/kurz.mp4' }] }]),
};
export const CONFIG = {
  theme: 'auto', region_title: 'Musterstadt', near: ['Lindenau'],
  region: [{ entity: 'sensor.news_zeitung', name: 'Tageblatt' }, { entity: 'sensor.news_stadt', name: 'Stadt Musterstadt' }],
  national: 'sensor.news_deutschland', world: 'sensor.news_welt',
  brief: 'sensor.news_kurz', brief_title: 'Nachrichten in 100 Sekunden',
  live: [{ name: 'Sender 1', channel: 'UCaaaaaaaaaaaaaaaaaaaaaa' }, { name: 'Sender 2', channel: 'UCbbbbbbbbbbbbbbbbbbbbbb' }],
};
