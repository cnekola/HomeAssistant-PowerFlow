# HomeAssistant-PowerFlow

Öffentliches Repo: Lovelace-Karte `custom:powerflow-card`, reines JavaScript ohne Build und ohne Bibliotheken.

## Regeln
- Nur Demo-Daten und neutrale Entitätsnamen, keine echten Werte oder Zugangsdaten.
- Eigener Code. Aus `alex-taylor/energy-distribution-ext` (GPL-3.0) nur Ideen, nichts kopieren.
- Dateiname `HomeAssistant-PowerFlow.js` muss gleich dem Repo-Namen bleiben (HACS).
- Kein Eingriff in das HA von Chris ohne sein OK.

## Test und Screenshot
`python3 tools/screenshot.py` rendert `tools/demo.html` nach `images/powerflow-card.png`.

## Release
1. `VERSION` und Kopfkommentar in der JS-Datei anheben, committen, pushen.
2. Chris legt das Release im GitHub-Browser an (Tag `vX.Y.Z`); `gh release` geht in Claude-Sitzungen nicht.
