# Auto Battler – Prototyp

Asynchroner 1v1-Auto-Battler mit Items, Synergien und automatischem Kampf. Dies ist der Browser-Prototyp (MVP).
Regeln und Items stammen aus dem Mini-Design-Dokument (Stand 11.12.2026).

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `src/engine/` | Kampf-Simulation ohne Grafik (deterministisch, läuft im Browser, in Tests und im Balancing-Werkzeug) |
| `src/data/` | **Alle Spielwerte**: `items.ts` (18 Items), `rules.ts` (Kampfregeln, Perks), `demoBuilds.ts` (Beispiel-Builds) |
| `src/App.tsx` | Browser-Oberfläche (React) |
| `scripts/` | Hilfsprogramme für die Konsole |

Zahlenwerte werden nur in `src/data/` geändert, nie im Engine-Code.

## Befehle

```bash
npm install        # einmalig
npm run dev        # Spiel lokal im Browser starten
npm test           # alle automatischen Tests
npm run sim -- 0 1 # Beispielkampf in der Konsole (Nummern der Beispiel-Builds)
npm run build      # Version für GitHub Pages bauen
```

## Annahmen zu Regel-Details

Wo das Design-Dokument eine Frage offen lässt, gilt vorerst:

1. Im selben Tick handeln beide Spieler nacheinander; in ungeraden Ticks beginnt Spieler A, in geraden Spieler B. Tod wird erst am Tick-Ende geprüft.
2. Gift und Verbrennung ticken nach der Kampfuhr (Gift bei jeder vollen Sekunde, Verbrennung alle 0,5 s), nicht ab dem Zeitpunkt der Anwendung.
3. Ein volles Item beginnt wieder bei 0; überschüssige Ladung verfällt.
4. Items, die durch Kettenreaktor oder Phönixfeder sofort auslösen, behalten ihre bisherige Ladung.
5. „Laden um X s“ (Aufziehschlüssel, Lavaherz): Wird das Item dadurch voll, löst es sofort als Teil der Kette aus.
6. Hast von mehreren Sanduhren addiert sich in der Dauer.
7. Multicast gilt auch, wenn ein Item durch eine Kette ausgelöst wird.
8. Krötenamulett gibt bei jeder Auslösung eines benachbarten Gift-Items +1 Gift, auch bei Schlangenstab und Seuchenkessel.
9. Giftmischer gibt +1 auf jede Gift-Anwendung, auch auf das Zusatz-Gift des Krötenamuletts. Das Verdoppeln durch den Seuchenkessel zählt nicht als Anwendung.
10. Schlangenstab (Schaden pro Gift-Stapel), Lavaherz (2 × Verbrennung) und die Obergrenze des Seuchenkessels (+10) skalieren mit der Stufe. Die 0,2 s Aufladung des Lavaherzes skalieren nicht.
11. Aufziehschlüssel: „alle Nachbarn“ schließt das linke Item selbst ein.
12. Phönixfeder wird direkt nach jedem HP-Verlust geprüft, auch wenn die HP dabei auf 0 oder darunter fallen. Weil Tod erst am Tick-Ende zählt, kann sie so noch retten.
13. Brandstifter: Verbrennung, die man selbst verteilt, tickt alle 0,4 s statt 0,5 s (auf ganze Ticks gerundet).
14. Schutzgrenzen: höchstens 5 Auslösungen pro Item und Tick, Trigger-Ketten höchstens 20 Schritte tief.
