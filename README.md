# PowerFlow Card für Home Assistant

Dashboard-Karte im Look der HA-Energieverteilung: **Netz, PV, Gas, Wasser und Haus** live mit animiertem Fluss, dazu die **größten Stromverbraucher** automatisch sortiert.

![PowerFlow Card mit Demo-Daten](images/powerflow-card.png)

*Alle Werte im Bild sind Demo-Daten.*

## Installation

1. In HA den Marketplace (HACS) öffnen → **Benutzerdefinierte Repositories**.
2. `https://github.com/cnekola/HomeAssistant-PowerFlow` eintragen, Typ **Dashboard**.
3. **PowerFlow** herunterladen, Browser neu laden (Strg+F5).
4. Dashboard bearbeiten → Karte hinzufügen → **PowerFlow**.

## Konfiguration

Alles geht im visuellen Editor, je Bereich ein aufklappbarer Abschnitt. Beispiel als YAML:

```yaml
type: custom:powerflow-card
title: Energiefluss (live)
grid_entity: sensor.netz_leistung
solar_entity: sensor.pv_leistung
home_entity: sensor.haus_leistung
gas_entity: sensor.therme_brennerleistung
gas_power_kw: 14
water_entity: sensor.wasser_durchfluss
grid_today_entity: sensor.netz_tag
solar_today_entity: sensor.pv_tag
gas_today_entity: sensor.gas_tag
water_today_entity: sensor.wasser_tag
home_today_entity: sensor.haus_tag
device_count: 5
min_watt: 5
```

| Option | Bedeutung | Standard |
|---|---|---|
| `title` | Titel der Karte | Energieverteilung |
| `grid_entity`, `solar_entity`, `home_entity` | Leistung in W oder kW | – |
| `gas_entity` | Brennerleistung in % (Anzeige ist eine Schätzung) | – |
| `gas_power_kw` | Nennleistung der Therme in kW | 14 |
| `water_entity` | Durchfluss in L/min | – |
| `grid_today_entity`, `solar_today_entity`, `gas_today_entity`, `water_today_entity`, `home_today_entity` | Tageswerte (z. B. Verbrauchszähler-Helfer) | – |
| `device_count` | Anzahl Verbraucher, 3 bis 8 | 5 |
| `min_watt` | Mindestleistung eines Verbrauchers | 5 |
| `device_pattern` | RegEx auf die Entitäts-ID, leer = alle Leistungssensoren | – |
| `exclude` | Entitäten, die nie als Verbraucher erscheinen | – |
| `animated` | Fluss animieren | true |
| `grid_name`, `grid_icon`, `grid_color` (ebenso `solar_`, `gas_`, `water_`, `home_`) | eigener Name, Icon, Farbe je Kreis | – |
| `device_color_1` … `device_color_8` | Farbe je Verbraucher-Platz | Vorschlagsfarben |

Kreise ohne gewählte Entität werden ausgeblendet.

## Bedienung

- **Klick auf einen Kreis** öffnet den Verlauf der Entität, Klick auf den kleinen Tageswert den Verlauf des Tageswerts.
- Ohne Fluss wird die Linie **grau**, der Kreis zeigt seine Farbe gedämpft.
- Der **Ring ums Haus** zeigt den aktuellen Anteil von Netz und PV.

## Lizenz

MIT
