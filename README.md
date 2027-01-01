# Nachrichtenkarte fürs Wall Panel

Eine Seite für Home Assistant, gebaut für ein Wall Panel (1280 × 1024, quer): morgens kurz draufschauen und losfahren. **80 % Region**, dazu je eine Top-Meldung aus Deutschland und der Welt.

![Nachrichten mit Beispieldaten, hell](docs/vorschau.png)

![Eilband mit geöffneter Meldung, ausgedachtes Beispiel](docs/vorschau-eilband.png)

![Warnfenster mit Warngebiet auf der Landkarte, ausgedachtes Beispiel](docs/vorschau-warnung.png)

[Morgens](docs/vorschau-morgen.png), [dunkel](docs/vorschau-dunkel.png), [geöffnete Meldung](docs/vorschau-meldung.png), [Livestream neben den Meldungen](docs/vorschau-live.png), [Warnfenster dunkel](docs/vorschau-warnung-dunkel.png), [Warnung woanders](docs/vorschau-warnung-fern.png). *Alle Meldungen sind ausgedacht.*

Gleiches Aussehen wie die anderen Wall-Panel-Karten, siehe [docs/design-system.md](docs/design-system.md).

## Was die Karte zeigt

- **Für unterwegs:** bis zu drei regionale Meldungen der letzten 24 Stunden über Brücken, Sperrungen, Baustellen, Bus und Bahn. Was aufhalten kann, steht links. Gibt es keine, verschwindet der Bereich.
- **Region:** ein Aufmacher mit Bild und eine Liste, zusammen mit „Für unterwegs“ acht Meldungen. Neues und Orte aus `near` stehen vorn, eine einzelne Quelle füllt höchstens die halbe Liste, solange andere etwas haben. Doppelte Meldungen erscheinen einmal.
- **Deutschland und Welt:** je die fünf obersten Meldungen, im Wechsel alle 25 Sekunden. Wischen oder die Pfeile neben den Punkten blättern von Hand, danach bleibt die Kachel eine Minute stehen. Bei mehreren Feeds wechseln sich die Quellen ab.
- **Morgens von 6 bis 9 Uhr** steht oben „Das Wichtigste“: fünf Schlagzeilen, drei aus der Region, eine aus Deutschland, eine aus der Welt. Daneben ein Kurzvideo aus einem Podcast-Feed oder der Livestream.
- **Antippen** öffnet den Kurztext aus dem Feed groß, mit QR-Code zum Weiterlesen am Handy. Das Fenster schließt sich nach 90 Sekunden von selbst. Ganze Artikel lädt die Karte nicht.
- **Aktuell bleiben:** Beim Öffnen und danach alle zehn Minuten, solange die Karte zu sehen ist, holt sie die Feeds von selbst. Der Knopf neben der Uhr zeigt den Stand; Antippen sucht sofort und meldet, ob etwas Neues dabei war. Neue Meldungen tragen eine Stunde lang die Marke „Neu“ (gemerkt je Gerät).
- **Livestream nebenher:** Ein Knopf je Sender startet dessen YouTube-Livestream links neben den Meldungen, zuerst ohne Ton. Noch einmal antippen beendet ihn, ebenso der Wechsel der Ansicht oder die Zeit aus `live_minutes`.
- **Eilband:** Bei einer Eilmeldung der Tagesschau oder einer schweren oder extremen NINA-Warnung liegt oben ein rotes Band, egal welche Ansicht offen ist. Antippen zeigt den Text mit Verhaltenshinweisen und QR-Code, „Gelesen“ blendet die Meldung zwölf Stunden aus. Leichtere Warnungen und Entwarnungen lösen es nicht aus. Es erscheint auf Bildschirmen ab 1000 Pixel Breite.
- **Warnfenster mit Karte:** Ein Tipp auf eine NINA-Warnung im Band öffnet ein Fenster über den ganzen Bildschirm. Oben steht, ob das eigene Haus im Warngebiet liegt. Die Landkarte zeigt das Gebiet und die eigenen Orte, daneben stehen die Verhaltenshinweise, die Entfernung je Ort und wer dort ist, unten die Meldung im Wortlaut. Es schließt sich nach fünf Minuten von selbst.
- **Bezahlartikel** tragen das Schild der Zeitung, wenn es im Titel in eckigen Klammern steht, z. B. „MT+“. Sie rutschen in der Reihenfolge nach hinten.

## Einbau

1. HACS → **Benutzerdefinierte Repositories** → `https://github.com/renespeaker/ha-news-card`, Typ **Dashboard**, herunterladen, Browser neu laden.
2. Die Integration [Feedparser](https://github.com/custom-components/feedparser) (ab 1.5.0) über HACS installieren und je Feed einen Sensor anlegen, siehe [examples/feeds.yaml](examples/feeds.yaml).
3. Eine Ansicht vom Typ **Panel (eine Karte)** anlegen, siehe [examples/wandpanel.yaml](examples/wandpanel.yaml).

| Option | Bedeutung |
|---|---|
| `region` | **Pflicht.** Feeds der Region, je `entity` und `name` (Quelle, wie sie unter der Meldung steht) |
| `national`, `world` | Feeds für Deutschland und die Welt, gleiche Schreibweise |
| `near` | Orte in der Nähe; Meldungen darüber rücken nach vorn |
| `far` | Randorte; Meldungen mit diesen Wörtern im Titel rutschen nach hinten |
| `way_hours` | So viele Stunden bleibt eine Meldung unter „Für unterwegs“: Standard `24` |
| `rotate` | Sekunden, nach denen Deutschland und Welt weiterschalten: Standard `25`, mindestens 5, `0` = nur von Hand |
| `morning` | Zeitraum des Morgenmodus: Standard `"06:00-09:00"`, `false` schaltet ihn ab |
| `brief` | Sensor eines Podcast-Feeds mit Video oder Audio (`links` unter `inclusions`), gezeigt wird die neueste Folge. Dazu `brief_title` und `brief_button` für die Beschriftung |
| `sound` | `false` blendet den Tonknopf aus und bittet YouTube um Untertitel, für Panels ohne Lautsprecher |
| `way_words` | Zusätzliche Wörter im Titel, die zu „Für unterwegs“ gehören |
| `hide` | Meldungen mit diesen Wörtern im Titel weglassen |
| `quiet` | `true` (Standard) lässt Meldungen über Mord, Sexualverbrechen und Ähnliches weg, weil Kinder mitlesen. `false` zeigt alles |
| `refresh` | Minuten zwischen zwei automatischen Abrufen, solange die Karte zu sehen ist: Standard `10`, mindestens 5, `0` schaltet es ab |
| `live` | Livesender, je `name` und `channel` (YouTube-Kanal-ID, beginnt mit `UC`; zeigt, was dort gerade live läuft) oder `video` (feste YouTube-Video-ID) |
| `live_minutes` | Nach so vielen Minuten endet der Livestream von selbst: Standard `120`, `0` = nie |
| `region_title`, `national_title`, `world_title`, `way_title`, `morning_title`, `title` | Überschriften |
| `alert` | `false` schaltet das Eilband auf diesem Gerät ab. Gilt, sobald die Karte dort einmal zu sehen war |
| `alert_places` | Orte im Warnfenster neben Zuhause, bis zu vier: Zonen wie `zone.schule` oder `{ zone: zone.schule, name: Schule }`. Gilt auf diesem Gerät, sobald die Karte dort einmal zu sehen war |
| `alert_persons` | Nur diese Personen im Warnfenster nennen, `[]` = niemanden. Standard: alle, die in der Zone sind |
| `theme` | `light` (Standard), `dark` oder `auto` (folgt Home Assistant) |

**Eilband einrichten:** NINA-Warnungen findet es selbst, sobald die [NINA-Integration](https://www.home-assistant.io/integrations/nina/) eingerichtet ist. Für Eilmeldungen den Sensor `News Eilmeldung` aus [examples/feeds.yaml](examples/feeds.yaml) anlegen oder die HACS-Integration [Eilwacht](https://github.com/eilwacht/integration) nehmen. Die Adresse der Tagesschau dahinter ist nicht offiziell dokumentiert und kann sich ändern. Zum Ausprobieren `?eilband-test` an die Adresse des Dashboards hängen.

**Warnfenster einrichten:** Den Block aus [examples/nina-gebiet.yaml](examples/nina-gebiet.yaml) in `configuration.yaml` einfügen und Home Assistant neu starten. Ohne ihn öffnet sich bei einer Warnung das einfache Fenster ohne Karte. Andere Karten öffnen das Warnfenster mit dem Ereignis `ha-nina-warnung` am `window`, `detail: { entity_id: 'binary_sensor.…' }`; die Startkarte `ha-start2-card` macht das ab 0.4.27. Die Landkarte lädt der Browser von OpenStreetMap.

**Quellen ohne eigenen Feed** gehen über Google News, siehe zweites Beispiel in [examples/feeds.yaml](examples/feeds.yaml). Dort gibt es nur Überschriften, keinen Kurztext und kein Bild; die Karte nimmt den angehängten Quellennamen aus dem Titel.

Die Bilder lädt der Browser direkt von der Seite der jeweiligen Zeitung. Der Livestream kommt von YouTube; vor dem Antippen wird dort nichts geladen.

## Entwickeln

```sh
npm test                # Logik-Tests
npm run build           # dist/ha-news-card.js aus src/ bauen
node test/preview.mjs   # Vorschaubilder in docs/ (braucht Playwright)
node test/preview-warnung.mjs   # Vorschaubilder des Warnfensters
```

Lizenz: [MIT](LICENSE). QR-Codes: [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) von Kazuhiko Arase, MIT.
