#!/bin/zsh
# Doppelklick startet das Spiel und öffnet den Browser. Beenden: Strg+C oder Fenster schließen.
cd "${0:A:h}" || exit 1
export PATH="$HOME/.local/node/bin:$HOME/.local/bin:$PATH"
URL="http://127.0.0.1:5275/"

stopp() { print "\n$1"; read -sk1 "?Taste drücken zum Schließen."; print; exit 1; }

command -v node >/dev/null || stopp "Node wurde nicht gefunden (erwartet unter ~/.local/node/bin)."

if lsof -nP -iTCP:5275 -sTCP:LISTEN >/dev/null 2>&1; then
  # Nur unser eigener Server antwortet hier mit einer JSON-Liste
  if [[ "$(curl -s -m 3 "${URL}api/sounds")" == \[* ]]; then
    print "Das Feuerwerk läuft bereits."; open "$URL"; exit 0
  fi
  stopp "Port 5275 ist von einem anderen Programm belegt:
$(lsof -nP -iTCP:5275 -sTCP:LISTEN)
Beende es und starte das Feuerwerk erneut."
fi

if [[ ! -d node_modules ]]; then
  print "Erster Start: Pakete werden installiert."
  npm install --no-fund --no-audit || stopp "Die Installation ist fehlgeschlagen."
fi

./node_modules/.bin/vite --open || stopp "Der Server wurde mit einem Fehler beendet."
