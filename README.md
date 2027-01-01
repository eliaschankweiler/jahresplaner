# Jahresplaner

Ein gemütlicher Pixel-Art-Jahresplaner für den Unialltag, mit der getigerten Katze **Mausi**, die gefüttert wird, wenn man ToDos abhakt.

Die App ist eine kleine Desktop-App (Electron) für macOS und Windows. Die Oberfläche ist ganz normales HTML, CSS und JavaScript und läuft auch direkt im Browser.

## Was die App kann

- **Drei Ansichten:** Woche, Monat und Jahr, umschaltbar oben rechts. Dazu „Heute" und Blättern mit den Pfeilen.
- **Einträge:** Titel, Datum, Uhrzeit, Bereich und Art (ToDo oder Termin).
- **Mehrtägig und ganztägig:** Unter „Bis (optional)" ein Enddatum wählen, dann gilt der Eintrag für alle Tage dazwischen. Mit „Ganztägig" entfällt die Uhrzeit. Der Eintrag erscheint an jedem Tag der Zeitspanne in Monat, Woche und Jahr.
- **Bereiche bearbeitbar:** Im Kasten „Bereiche" rechts unten kann man Bereiche umbenennen, umfärben, löschen und neue anlegen. Der letzte Bereich lässt sich nicht löschen. Wird ein Bereich gelöscht, wandern seine Einträge in den ersten Bereich.
- **Tagesplan:** Rechts stehen die Einträge des gewählten Tages und das Formular für neue Einträge.
- **Mausi:** Die Katze hat eine Sättigung, die mit der Zeit sinkt (4 Punkte pro Stunde). **Jedes** abgehakte ToDo gibt 25 Punkte und macht Mausi glücklich (sie hüpft mit Herzchen). Unter 35 hat Mausi großen Hunger.
- **Uhrzeit und Wetter:** Oben rechts stehen Uhrzeit und Datum. Im Kasten „Wetter“ rechts steht das Wetter für einen Ort, den man unter **Anpassen → Ort & Wetter** sucht. Der Hintergrund wechselt passend zum Wetter und zur Tageszeit (Sonne, Wolken, Regen, Schnee, Gewitter, Nacht). Der Schalter „Wetter als Hintergrund“ schaltet das aus; dann gilt wieder die eigene Hintergrundfarbe.

Alle Einträge und Mausis Zustand werden lokal auf dem Rechner gespeichert. Es gibt kein Konto und kein Internet nötig. Nur die Update-Prüfung fragt bei GitHub nach, ob es eine neue Version gibt, und die Wetteranzeige fragt beim Anbieter Open-Meteo nach dem Wetter für den gewählten Ort.

## Datenschutz beim Wetter

Für das Wetter fragt die App den kostenlosen Dienst **Open-Meteo** (open-meteo.com) nach dem Wetter für den Ort, den man selbst gewählt hat. Dabei werden nur die Koordinaten dieses Ortes gesendet, kein Name, keine Kennung und kein Standort des Geräts. Die Antwort wird nur lokal gespeichert. Ohne Ort oder ohne Internet läuft die App normal weiter und zeigt kein Wetter. Die Uhrzeit kommt von der Systemuhr.

## Projektstruktur

```
index.html            Grundgerüst der Oberfläche
style.css             Aussehen (Farben, Layout, Pixel-Rahmen, Schriften)
app.js                Die ganze App-Logik: Kalender, Einträge, Katze
main.js               Electron-Start: Fenster, Menü, Update-Prüfung, Testmodus
preload.js            Brücke zwischen App und Update-Prüfung
assets/fonts/         Die Pixel-Schriften (lokal, offline nutzbar)
build/icon.png        App-Icon, erzeugt aus der Katze in app.js
tools/make-icon.js    Erzeugt build/icon.png neu
.github/workflows/    Baut die Mac-App automatisch auf GitHub
dist/                 Fertige Installationsdateien (wird beim Bauen erzeugt)
```

## Wo ändere ich was?

| Ich möchte … | Datei |
| --- | --- |
| Start-Bereiche (Name, Farbe) ändern | `app.js` oben: `DEFAULT_CATEGORIES` (gilt für neue Installationen; bestehende Daten behalten ihre Bereiche) |
| Texte, Reihenfolge der Einträge ändern | `app.js` (oben: `MONTHS`, Texte in den HTML-Bausteinen) |
| Mausi schneller/langsamer hungrig machen | `app.js`: `DECAY_PER_HOUR` und `FEED_AMOUNT` |
| Die Katze umzeichnen | `app.js`: `CAT_ROWS` (Pixel-Zeichen, `o` Umriss, `b` Fell, `d` Streifen …) und `PALETTE` |
| Farben, Schriften, Abstände ändern | `style.css` (oben in `:root` stehen die Farben) |
| Fenstergröße, App-Name, Mac-Einstellungen | `main.js` und `package.json` (`build`) |
| Das App-Icon ändern | `npm run icon` zeichnet es neu aus der Katze |

Nach jeder Änderung: `npm start` zeigt die App sofort. `npm run smoke` prüft die Grundfunktionen in wenigen Sekunden.

## Lokal starten (Windows oder Mac)

Voraussetzung: [Node.js](https://nodejs.org) (Version 20 oder neuer).

```bash
npm install
npm start
```

## Mac-App bauen

Die fertige `.dmg`-Datei kann nur auf einem Mac gebaut werden. Es gibt zwei Wege:

### Weg 1: Auf einem Mac

```bash
npm install
npm run dist:mac
```

Danach liegen in `dist/` zwei Dateien:

- `Jahresplaner-1.0.3-arm64.dmg` für Macs mit Apple-Chip (M1, M2, M3 …)
- `Jahresplaner-1.0.3.dmg` für ältere Macs mit Intel-Prozessor

Diese Datei auf den Mac der Freundin kopieren, öffnen und die App in den Programme-Ordner ziehen.

### Weg 2: Ohne Mac, über GitHub

Das Projekt enthält einen Bauplan für GitHub (`.github/workflows/build-mac.yml`). Er läuft nur von Hand, nicht bei jedem Push. So wird nicht bei jeder Änderung eine neue Version veröffentlicht.

1. Das Projekt liegt im öffentlichen GitHub-Repository `eliaschankweiler/jahresplaner`.
2. Auf GitHub den Reiter **Actions** öffnen.
3. Den Workflow **Mac-App bauen** auswählen und auf **Run workflow** klicken.
4. Nach etwa 5 Minuten erscheint unter **Artifacts** das Paket `Jahresplaner-macOS`. Es enthält beide `.dmg`-Dateien.
5. Der Workflow legt zusätzlich ein Release `v<version>` mit denselben Dateien an.

## Updates (neue Versionen)

Die App prüft beim Start, ob es auf GitHub eine neue Version gibt. Der Kasten „Updates" rechts unten zeigt das Ergebnis. Mit Klick auf **Herunterladen** öffnet sich der Browser mit der passenden `.dmg`-Datei. Danach die neue App öffnen und die alte im Programme-Ordner ersetzen. Die Einträge bleiben erhalten.

So kommt eine neue Version zu den Nutzern (nur wenn man wirklich veröffentlichen will):

1. In `package.json` bei `version` die Nummer erhöhen, zum Beispiel von `1.0.3` auf `1.0.4`.
2. Änderungen committen und auf `main` pushen. Es wird dabei nichts gebaut oder veröffentlicht.
3. Auf GitHub unter **Actions** den Workflow **Mac-App bauen** von Hand starten (**Run workflow**).
4. GitHub Actions baut die App und legt ein Release `v1.0.4` mit den `.dmg`-Dateien an.

Hinweis: Die Update-Prüfung in der App braucht ein öffentliches Repository und Internet. Ohne Internet zeigt die App „Update-Prüfung gerade nicht möglich". Ein Ein-Klick-Update, das die App selbst austauscht, geht nur mit einem Apple-Entwicklerkonto (99 $ pro Jahr), weil macOS nur signierte Updates zulässt.

## Lizenzen

- Der eigene Code steht unter der MIT-Lizenz (siehe `LICENSE`).
- Die Schriften Pixelify Sans und Press Start 2P stehen unter der SIL Open Font License. Die Lizenztexte liegen in `assets/fonts/`.

### Hinweis zur ersten Öffnung

Die App ist nicht von Apple signiert (das kostet ein Apple-Entwicklerkonto, 99 € pro Jahr). Deshalb zeigt macOS beim ersten Öffnen eine Warnung.

So öffnet man sie trotzdem:

1. Die App in den Programme-Ordner ziehen.
2. Mit **Rechtsklick → Öffnen** starten und im Dialog **Öffnen** wählen.

Das muss man nur einmal machen. Danach startet die App normal.

Wenn die Meldung „App ist beschädigt" erscheint (kommt bei Downloads über den Browser vor), hilft im Terminal:

```bash
xattr -cr /Applications/Jahresplaner.app
```

## Windows-App bauen (optional)

```bash
npm run dist:win
```

Erzeugt in `dist/` einen Installer für Windows.

## Browser-Version

`index.html` doppelklicken oder den Ordner mit einem kleinen Webserver ausliefern. Die Browser-Version speichert die Daten getrennt von der Desktop-App.

## Hinweis zu den Daten

Die Daten liegen nur lokal im Benutzerprofil (Electron: `~/Library/Application Support/Jahresplaner` auf dem Mac). Es gibt keine Cloud-Sicherung. Wer die Einträge sichern möchte, sollte sie nicht löschen, ohne vorher ein Backup des Ordners zu machen — oder wir bauen später eine Export-Funktion ein.
