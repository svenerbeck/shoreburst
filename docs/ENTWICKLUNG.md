# Entwicklungsnotizen

Start: Doppelklick auf „Feuerwerk starten.command“ oder `npm run dev`, dann http://127.0.0.1:5275/

- Tasten: 1–0, Q, W … zünden Raketen, K den Komodo 6000, Shift + Taste zündet sofort am Himmel, Leertaste Musik, C Kamera, Maus ziehen zum Umsehen, Mausrad zum Zoomen, O oder Schalter „Stadt dunkel“ löscht alle Stadtlichter, H oder Schalter „Vollbild“ oben rechts zeigt bildschirmfüllend nur das Feuerwerk (zurück mit Escape), das Spiel startet am dunklen Seeufer, Schalter „Seeufer“ wechselt nach Manhattan und zurück, Schalter „Umgebung“ schaltet Zuschauer, Vögel und Autoalarme, Schalter „Hobbyfilmer“ (nur Zuschaueransicht) filmt wie mit dem Camcorder mit: schwenkt zum Geschehen, zoomt, verwackelt und verliert ab und zu die Schärfe, Schalter „Kamera ruhig“ stellt Handzittern und Erschütterungen ab.
- Einstellungen (`src/einstellungen.js`): Kamera, Szene, Bild, Qualität, Ton und Show. Neue Regler dort eintragen, die Wirkung steht in `WIRKT` in `src/main.js`. Gespeichert wird im Browser.
- Sprache: Englisch ist Standard, umschaltbar oben rechts und auf der Startseite. Im Quelltext stehen die deutschen Texte, die englischen in `src/woerter.js`; `npm test` meldet jeden Text ohne Übersetzung.
- Studio (`src/studio.js`, öffnet sich beim Klick auf die Zeitleiste): drei Spuren für Raketen, Kamera und Sprecher, mit und ohne Musik. Raketen und Kameras werden hineingezogen, der Plan von oben legt Seite und Entfernung fest. `src/skizze.js` zeichnet die schlanke Vorschau, `src/regieplan.js` enthält Kameraschnitt, Drohnenflug und KI-Schnitt als reine Logik.
- Schnittplatz (`src/werkbank.js`, Knopf rechts auf der Zeitleiste): alle Spuren untereinander, einklappbar, das Feuerwerk läuft im kleinen Monitor (3D oder schlank). Cmd/Strg + C, X, V, D, A, Z.
- Zerlegte Motive (`src/teile.js`): Schriftzüge, Zeichnungen und flache Figuren platzen Buchstabe für Buchstabe aus einer Rakete oder steigen als mehrere kleine Raketen.
- Aufnahme (roter Punkt neben den Spuren): jede Zündung landet auf der Zeitleiste. Die Zeichen links in der Ablage filtern nach Effektart (`ARTEN` in `src/pyro.js`).
- Geschwindigkeit: Drohne in km/h je Strecke (`flugBei` in `src/regieplan.js`), Raketen je Zündung oder im Editor.
- Regieraum (Kameraspur im Schnittplatz): alle sechs Kameras als Livebild, Drüberfahren zeigt sie im Monitor, Klick oder 1 bis 6 schneidet. Im Zeitlineal ziehen legt eine Schleife an, Klick daneben oder Escape hebt sie auf. Die Feuerwerk-Spur hat Unterspuren je Effektart.
- Projekte (`src/projekt.js`, `src/projektfenster.js`, `server/projekte.js`): Cmd/Strg + S, automatisches Sichern, Ablage im Ordner `projekte/` (nicht in Git). „Als Datei sichern“ packt Musik, Raketen, Kameras und Stimmen in eine `.firework`-Datei.
- Video: `src/export.js` rechnet Bild für Bild und schreibt MP4 (H.264 und AAC) bis 4K, im Browser, ohne Upload.
- Dienste (`server/dienste.js`): Stimmen des Computers, lokaler Sprachserver, ElevenLabs, Fish Audio, DeepSeek oder eine OpenAI-kompatible Schnittstelle. Schlüssel liegen in `~/.config/feuerwerk/schluessel.json`, nur für den Nutzer lesbar.
- Eigene Raketen liegen in `eigene-raketen.json` und im Browser. Aus Playlists bleiben die letzten 40 Stücke im `music-cache`.
- `npm test` prüft Beat-Analyse, Prompt-Erkennung, Bildanalyse, Timeline und lokale API.
- `npm run assets` baut die 3D-Modelle aus `blender/assets.py` neu, `npm run sounds` die Klangebenen.
- ElevenLabs-Klänge: `ELEVENLABS_API_KEY=… npm run sounds:elevenlabs`. Dateien in `public/sounds/ai/` werden automatisch bevorzugt.

## Bildkern dieser Fassung (`src/echt/`)

- `kern.js`: jede Bombe besteht aus einzelnen Sternen, jeder Stern verliert hunderte Glutkörner und zieht einen Rauchfaden. Alles wird in der Grafikkarte aus der Zeit gerechnet und über die Verschlusszeit verschmiert.
- `ansicht.js`: Himmel, Dunst, Rauchbank, Skyline (Foto), Wasser mit Spiegelung, Ufer.
- `kamera.js`: Belichtungsautomatik, Streulicht, Farbüberlauf, Rauschen wie bei einer Handykamera.
- Ufer und Lautsprechertürme sind mit Raytracing (Blender Cycles) für zehn Lichtrichtungen vorgerechnet. Das Spiel mischt daraus das Licht jeder Explosion. Neu rechnen: `blender/ufer.py`, danach `blender/ufer-pack.py`, Ergebnis nach `public/textures/ufer0–4.webp`. Der Standort der Kamera (0 / 2,3 / 2) ist darin fest eingerechnet, deshalb kann man sich umsehen, aber nicht herumlaufen.
- Qualität (`src/qualitaet.js`): „Auto“ misst jede Sekunde die Bildrate und steigt auf einer Leiter aus sechs Stufen (432p bis 1080p, dazu Funken, Rauch, Spiegelung, Schatten). Fest wählbar sind Niedrig, Mittel, Hoch, Ultra und eigene Werte, dazu 30, 60 oder 120 Bilder pro Sekunde.
