import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../data/config';
import { ITEMS } from '../data/items';
import { COMBAT_RULES } from '../data/rules';
import { formatLog, simulate, type SimulationConfig } from './simulate';
import type { BattleResult, Build, Level, PerkId } from './types';

type Spec = [defId: string, x: number, y: number, level?: Level];

function build(name: string, specs: Spec[], perks: PerkId[] = [], round = 1): Build {
  return { name, round, perks, items: specs.map(([defId, x, y, level]) => ({ defId, x, y, level: level ?? 1 })) };
}

const EMPTY = build('Leer', []);

/** Lässt den Kampf nur bis `ms` laufen, um den Zwischenstand zu prüfen. */
function until(ms: number, overrides: Partial<SimulationConfig['rules']> = {}): SimulationConfig {
  return { ...DEFAULT_CONFIG, rules: { ...COMBAT_RULES, maxBattleMs: ms, ...overrides } };
}

function run(a: Build, b: Build, ms?: number, overrides?: Partial<SimulationConfig['rules']>): BattleResult {
  return simulate(a, b, ms === undefined ? DEFAULT_CONFIG : until(ms, overrides));
}

const times = (r: BattleResult, kind: string, textPart: string) => r.log.filter((e) => e.kind === kind && e.text.includes(textPart)).map((e) => e.timeMs);

describe('Daten', () => {
  it('hat genau 18 Items: 3 neutrale und je 5 Gift, Feuer, Uhrwerk', () => {
    expect(ITEMS).toHaveLength(18);
    const count = (d: string) => ITEMS.filter((i) => i.direction === d).length;
    expect([count('neutral'), count('gift'), count('feuer'), count('uhrwerk')]).toEqual([3, 5, 5, 5]);
  });
  it('hat eindeutige IDs und Namen', () => {
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(18);
    expect(new Set(ITEMS.map((i) => i.name)).size).toBe(18);
  });
});

describe('Grundregeln', () => {
  it('ist deterministisch: gleicher Kampf ergibt exakt dasselbe Log', () => {
    const a = build('A', [['giftdolch', 0, 2], ['kroetenamulett', 1, 2], ['spinnenglas', 2, 2], ['spiegelprisma', 3, 2], ['feuerbombe', 4, 2], ['sanduhr', 1, 1]]);
    const b = build('B', [['fackel', 0, 2], ['blasebalg', 1, 2], ['lavaherz', 2, 2], ['zahnrad', 3, 2], ['kettenreaktor', 4, 2], ['phoenixfeder', 2, 1]]);
    expect(formatLog(run(a, b).log)).toBe(formatLog(run(a, b).log));
  });

  it('zeichnet auf Wunsch einen Zustand pro Tick auf, ohne das Ergebnis zu ändern', () => {
    const a = build('A', [['rostiges_schwert', 0, 0], ['fackel', 1, 0]]);
    const plain = run(a, EMPTY);
    const withFrames = simulate(a, EMPTY, DEFAULT_CONFIG, { recordFrames: true });
    expect(formatLog(withFrames.log)).toBe(formatLog(plain.log));
    expect(plain.frames).toBeUndefined();
    expect(withFrames.frames).toHaveLength(withFrames.durationMs / 100 + 1);
    const at3 = withFrames.frames![30].fighters[0].items;
    expect(at3.find((i) => i.x === 1)).toMatchObject({ charge: 0, activations: 1 });
    expect(at3.find((i) => i.x === 0)!.charge).toBeCloseTo(0.75);
  });

  it('Start-HP = 80 + 20 × Runde', () => {
    expect(run(build('A', [], [], 1), build('B', [], [], 5), 100).fighters.map((f) => f.maxHp)).toEqual([100, 180]);
  });

  it('Rostiges Schwert macht alle 4 s 5 Schaden', () => {
    const r = run(build('A', [['rostiges_schwert', 0, 0]]), EMPTY, 12_000);
    expect(times(r, 'damage', 'Rostiges Schwert')).toEqual([4000, 8000, 12000]);
    expect(r.fighters[1].hp).toBe(85);
  });

  it('Stufen skalieren: Silber ×2, Gold ×3, Diamant ×5', () => {
    for (const [level, dmg] of [[1, 5], [2, 10], [3, 15], [4, 25]] as const) {
      const r = run(build('A', [['rostiges_schwert', 0, 0, level]]), EMPTY, 4000);
      expect(r.fighters[1].hp).toBe(100 - dmg);
    }
  });

  it('Schild fängt Schaden ab und verfällt nicht', () => {
    const r = run(build('A', [['holzschild', 0, 0]]), build('B', [['rostiges_schwert', 0, 0]]), 8000);
    // 4 s: 5 Schaden auf HP; 5 s: +6 Schild; 8 s: 5 vom Schild geblockt
    expect(r.fighters[0]).toMatchObject({ hp: 95, shield: 1 });
  });

  it('Heilung geht nicht über die maximalen HP', () => {
    const r = run(build('A', [['heiltrank', 0, 0]]), EMPTY, 6000);
    expect(r.fighters[0].hp).toBe(100);
  });

  it('Gift: jede Sekunde Schaden in Höhe der Stapel, ignoriert Schild, Stapel bleiben', () => {
    const r = run(build('A', [['spinnenglas', 0, 0]]), build('B', [['holzschild', 0, 0]]), 7000);
    // 5 s: 3 Gift; 6 s und 7 s: je 3 Schaden
    expect(r.fighters[1]).toMatchObject({ hp: 94, shield: 6, poison: 3 });
  });

  it('Verbrennung: alle 0,5 s Schaden in Höhe der Stapel, danach -1 Stapel', () => {
    const r = run(build('A', [['fackel', 0, 0]]), EMPTY, 4000);
    // 3 s: 2 Verbrennung; 3,5 s: 2 Schaden (→1); 4,0 s: 1 Schaden (→0)
    expect(r.fighters[1]).toMatchObject({ hp: 97, burn: 0 });
  });

  it('Verbrennung trifft den Schild', () => {
    const r = run(build('A', [['fackel', 0, 0]]), build('B', [['holzschild', 0, 0, 2]]), 7000);
    // 3,5 s / 4,0 s: 2 + 1 Schaden auf HP; 5 s: 12 Schild; 6 s: 2 Verbrennung; 6,5 s / 7,0 s: 2 + 1 auf den Schild
    expect(r.fighters[1]).toMatchObject({ hp: 97, shield: 9, burn: 0 });
  });

  it('Erschöpfung ab 30 s: 1, 2, 3 … Schaden pro Sekunde, beide fallen gleichzeitig = Unentschieden', () => {
    const r = run(EMPTY, build('B', []));
    // 1+2+…+14 = 105 ≥ 100 → nach 43 s
    expect(r.winner).toBe('draw');
    expect(r.durationMs).toBe(43_000);
  });

  it('Gleiche Builds enden unentschieden (kein Vorteil für eine Seite)', () => {
    const specs: Spec[] = [['rostiges_schwert', 0, 2], ['fackel', 1, 2], ['giftdolch', 2, 2]];
    expect(run(build('A', specs), build('B', specs)).winner).toBe('draw');
  });

  it('Sieger wird erkannt', () => {
    const r = run(build('A', [['rostiges_schwert', 0, 0, 4], ['feuerbombe', 1, 0, 4]]), build('B', [['heiltrank', 0, 0]]));
    expect(r.winner).toBe(0);
    expect(r.fighters[1].hp).toBeLessThanOrEqual(0);
  });
});

describe('Gift-Items', () => {
  it('Giftdolch: 2 Schaden und 1 Gift', () => {
    const r = run(build('A', [['giftdolch', 0, 0]]), EMPTY, 3000);
    expect(r.fighters[1]).toMatchObject({ hp: 98, poison: 1 });
  });

  it('Schlangenstab: Schaden in Höhe des gegnerischen Gifts', () => {
    const r = run(build('A', [['spinnenglas', 0, 0], ['schlangenstab', 1, 0]]), EMPTY, 6000);
    // 5 s: 3 Gift; 6 s: Gift-Tick 3, Stab 3 Schaden
    expect(r.fighters[1].hp).toBe(94);
    expect(r.log.some((e) => e.text === 'Schlangenstab macht 3 Schaden an Leer → HP 94')).toBe(true);
  });

  it('Krötenamulett: benachbarte Gift-Items +1 Gift, andere Nachbarn nicht', () => {
    const r = run(build('A', [['giftdolch', 0, 0], ['kroetenamulett', 1, 0], ['rostiges_schwert', 2, 0]]), EMPTY, 4000);
    // 3 s: Dolch 1 + Amulett 1 = 2 Gift; Schwert (4 s) gibt kein Gift
    expect(r.fighters[1].poison).toBe(2);
  });

  it('Krötenamulett wirkt nicht diagonal', () => {
    const r = run(build('A', [['giftdolch', 0, 0], ['kroetenamulett', 1, 1]]), EMPTY, 3000);
    expect(r.fighters[1].poison).toBe(1);
  });

  it('Seuchenkessel verdoppelt Gift', () => {
    const r = run(build('A', [['spinnenglas', 0, 0], ['seuchenkessel', 1, 0]]), EMPTY, 10_000);
    // 5 s: 3, 10 s: 6, Kessel: +6 → 12
    expect(r.fighters[1].poison).toBe(12);
  });

  it('Seuchenkessel: höchstens +10 Stapel (Bronze)', () => {
    const r = run(build('A', [['spinnenglas', 0, 0, 3], ['seuchenkessel', 1, 0]]), EMPTY, 10_000);
    // Gold-Spinnenglas 9 Gift: 5 s → 9, 10 s → 18, Kessel +10 → 28
    expect(r.fighters[1].poison).toBe(28);
  });
});

describe('Feuer-Items', () => {
  it('Feuerbombe: 8 Schaden und 3 Verbrennung', () => {
    const r = run(build('A', [['feuerbombe', 0, 0]]), EMPTY, 6000);
    expect(r.fighters[1]).toMatchObject({ hp: 92, burn: 3 });
  });

  it('Blasebalg: benachbartes Feuer-Item gibt +1 Verbrennung', () => {
    const r = run(build('A', [['fackel', 0, 0], ['blasebalg', 0, 1]]), EMPTY, 3000);
    expect(r.fighters[1].burn).toBe(3);
  });

  it('Lavaherz: lädt 0,2 s pro gegnerischem Verbrennungs-Tick, Schaden = 2 × Verbrennung', () => {
    const r = run(build('A', [['fackel', 0, 0, 2], ['lavaherz', 1, 0]]), EMPTY, 5000);
    // Silber-Fackel 4 Verbrennung bei 3 s; Ticks bei 3,5 / 4,0 / 4,5 s laden je 0,2 s → Lavaherz (5 s CD) schon bei 4,5 s
    expect(times(r, 'activate', 'Lavaherz')).toEqual([4500]);
    // ausgelöst direkt nach dem Verbrennungs-Tick bei 4,5 s, danach hat der Gegner noch 1 Verbrennung → 2 Schaden
    expect(r.log.some((e) => e.timeMs === 4500 && e.text.startsWith('Lavaherz macht 2 Schaden'))).toBe(true);
  });

  it('Phönixfeder: einmal unter 30 % HP → 20 Heilung und eigene Feuer-Items lösen aus', () => {
    const attacker = build('A', [['rostiges_schwert', 0, 0, 4], ['rostiges_schwert', 1, 0, 4], ['rostiges_schwert', 2, 0, 4]]);
    const defender = build('B', [['phoenixfeder', 0, 0], ['fackel', 1, 0]]);
    const r = run(attacker, defender, 4000);
    // 3 × 25 Schaden bei 4 s → 25 HP (< 30) → +20 = 45; Fackel löst zusätzlich aus → 2 Verbrennung
    expect(r.fighters[1].hp).toBe(45);
    expect(r.fighters[0].burn).toBe(2);
    const full = run(attacker, defender);
    expect(full.log.filter((e) => e.text.includes('erwacht')).length).toBe(1);
  });
});

describe('Uhrwerk-Items', () => {
  it('Zahnrad: Nachbarn laden 15 % schneller', () => {
    const r = run(build('A', [['zahnrad', 0, 0], ['rostiges_schwert', 1, 0]]), EMPTY, 4000);
    // 115 ms pro Tick → 35 Ticks = 3,5 s
    expect(times(r, 'activate', 'Rostiges Schwert')).toEqual([3500]);
  });

  it('Zahnrad Diamant: +50 %', () => {
    const r = run(build('A', [['zahnrad', 0, 0, 4], ['rostiges_schwert', 1, 0]]), EMPTY, 3000);
    expect(times(r, 'activate', 'Rostiges Schwert')).toEqual([2700]);
  });

  it('Sanduhr: Nachbarn erhalten 2 s Hast (laden doppelt so schnell)', () => {
    const r = run(build('A', [['sanduhr', 0, 0], ['rostiges_schwert', 1, 0]]), EMPTY, 11_000);
    // Schwert 4 s; Sanduhr bei 7 s → Schwert hat 2,9 s geladen, mit Hast fertig bei 7,5 s;
    // danach noch 1,4 s Hast (2,8 s Ladung) + 1,2 s normal → 10,1 s
    expect(times(r, 'activate', 'Rostiges Schwert')).toEqual([4000, 7500, 10_100]);
  });

  it('Spiegelprisma: Item rechts daneben hat Multicast +1', () => {
    const r = run(build('A', [['spiegelprisma', 0, 0], ['rostiges_schwert', 1, 0]]), EMPTY, 4000);
    expect(r.fighters[1].hp).toBe(90);
  });

  it('Spiegelprisma wirkt nur nach rechts', () => {
    const r = run(build('A', [['rostiges_schwert', 0, 0], ['spiegelprisma', 1, 0]]), EMPTY, 4000);
    expect(r.fighters[1].hp).toBe(95);
  });

  it('Spiegelprisma: jede Auslösung zählt einzeln für Trigger (mit Blasebalg)', () => {
    const r = run(build('A', [['spiegelprisma', 0, 0], ['fackel', 1, 0], ['blasebalg', 2, 0]]), EMPTY, 3000);
    // 2 × (2 + 1) Verbrennung
    expect(r.fighters[1].burn).toBe(6);
  });

  it('Aufziehschlüssel: wenn das linke Item auslöst, laden alle Nachbarn um 0,5 s', () => {
    const r = run(build('A', [['rostiges_schwert', 0, 0], ['aufziehschluessel', 1, 0], ['rostiges_schwert', 2, 0]]), EMPTY, 8000);
    // 4 s: linkes Schwert löst aus → beide Schwerter laden 0,5 s: linkes startet bei 0,5 s,
    // rechtes (3,9 s + 0,5 s) löst sofort mit aus. 7,5 s: dasselbe noch einmal.
    expect(times(r, 'activate', 'Rostiges Schwert')).toEqual([4000, 4000, 7500, 7500]);
  });

  it('Kettenreaktor: benachbarte aktive Items lösen sofort aus (ohne ihre Ladung zu verlieren)', () => {
    const r = run(build('A', [['rostiges_schwert', 0, 0], ['kettenreaktor', 1, 0], ['rostiges_schwert', 2, 0]]), EMPTY, 8000);
    // 4 s: 2 Treffer; 8 s: 2 normale + 2 durch den Reaktor
    expect(r.fighters[1].hp).toBe(70);
  });

  it('Schutz: ein Item löst pro Tick höchstens 5-mal aus', () => {
    const r = run(build('A', [['kettenreaktor', 0, 0], ['kettenreaktor', 1, 0]]), EMPTY, 8000);
    const at8 = r.log.filter((e) => e.timeMs === 8000 && e.kind === 'activate');
    expect(at8.length).toBe(10);
    expect(r.log.some((e) => e.kind === 'limit')).toBe(true);
  });

  it('Schutz: Trigger-Ketten sind auf 20 Schritte begrenzt', () => {
    const r = run(build('A', [['kettenreaktor', 0, 0], ['kettenreaktor', 1, 0]]), EMPTY, 8000, { maxActivationsPerItemPerTick: 1000 });
    const at8 = r.log.filter((e) => e.timeMs === 8000 && e.kind === 'activate');
    // Schritt 0 bis 20 = 21 Auslösungen in der Kette, plus der zweite Reaktor, der danach normal auslöst
    expect(at8.length).toBeGreaterThanOrEqual(21);
    expect(at8.every((e) => !/\[Kette (2[1-9]|[3-9]\d)\]/.test(e.text))).toBe(true);
    expect(r.log.some((e) => e.kind === 'limit' && e.text.startsWith('Kette zu lang'))).toBe(true);
  });
});

describe('Perks', () => {
  it('Dicke Haut: +25 maximale HP', () => {
    expect(run(build('A', [], ['dicke_haut']), EMPTY, 100).fighters[0].maxHp).toBe(125);
  });
  it('Erster Schlag: Items starten zu 30 % aufgeladen', () => {
    const r = run(build('A', [['rostiges_schwert', 0, 0]], ['erster_schlag']), EMPTY, 3000);
    expect(times(r, 'activate', 'Rostiges Schwert')).toEqual([2800]);
  });
  it('Feinmechaniker: alle Items laden 10 % schneller', () => {
    const r = run(build('A', [['rostiges_schwert', 0, 0]], ['feinmechaniker']), EMPTY, 4000);
    expect(times(r, 'activate', 'Rostiges Schwert')).toEqual([3700]);
  });
  it('Giftmischer: jede Gift-Anwendung +1', () => {
    const r = run(build('A', [['spinnenglas', 0, 0]], ['giftmischer']), EMPTY, 5000);
    expect(r.fighters[1].poison).toBe(4);
  });
  it('Brandstifter: die eigene Verbrennung tickt alle 0,4 s statt 0,5 s', () => {
    const normal = run(build('A', [['fackel', 0, 0]]), EMPTY, 4000);
    expect(times(normal, 'damage', 'Verbrennung')).toEqual([3500, 4000]);
    const perk = run(build('A', [['fackel', 0, 0]], ['brandstifter']), EMPTY, 4000);
    expect(times(perk, 'damage', 'Verbrennung')).toEqual([3200, 3600]);
    expect(perk.fighters[1].hp).toBe(97);
  });
});

describe('Prüfung von Builds', () => {
  it('lehnt unbekannte Items ab', () => {
    expect(() => run(build('A', [['gibtsnicht', 0, 0]]), EMPTY)).toThrow(/unbekanntes Item/);
  });
  it('lehnt Items außerhalb des Grids ab', () => {
    expect(() => run(build('A', [['fackel', 5, 0]]), EMPTY)).toThrow(/außerhalb/);
  });
  it('lehnt zwei Items auf demselben Platz ab', () => {
    expect(() => run(build('A', [['fackel', 0, 0], ['holzschild', 0, 0]]), EMPTY)).toThrow(/demselben Platz/);
  });
});
