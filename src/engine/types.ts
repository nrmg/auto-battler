// Datentypen der Kampf-Engine. Diese Datei enthält KEINE Spielinhalte (Werte),
// nur die Bausteine, aus denen Items, Perks und Builds beschrieben werden.
// Die konkreten Werte stehen in src/data/.

/** 0 = Spieler A, 1 = Spieler B */
export type Side = 0 | 1;

/** Item-Stufe: 1 = Bronze, 2 = Silber, 3 = Gold, 4 = Diamant */
export type Level = 1 | 2 | 3 | 4;

/**
 * Ein Zahlenwert eines Items.
 * - eine einzelne Zahl ist der Bronze-Wert und wird mit dem Stufen-Faktor multipliziert (Silber ×2, Gold ×3, Diamant ×5)
 * - eine Liste gibt den Wert für jede Stufe ausdrücklich an [Bronze, Silber, Gold, Diamant] (für Ausnahmen)
 */
export type Scaled = number | readonly [number, number, number, number];

export type Direction = 'neutral' | 'gift' | 'feuer' | 'uhrwerk';

/** Wirkung, wenn ein Item auslöst (oder ein passiver Auslöser greift). */
export type Effect =
  /** Schaden am Gegner, trifft zuerst den Schild */
  | { type: 'damage'; amount: Scaled }
  /** Schild für sich selbst */
  | { type: 'shield'; amount: Scaled }
  /** Heilung für sich selbst, höchstens bis max. HP */
  | { type: 'heal'; amount: Scaled }
  /** Gift-Stapel auf den Gegner */
  | { type: 'poison'; amount: Scaled }
  /** Verbrennungs-Stapel auf den Gegner */
  | { type: 'burn'; amount: Scaled }
  /** Schaden = Faktor × Gift-Stapel des Gegners */
  | { type: 'damagePerEnemyPoison'; factor: Scaled }
  /** Schaden = Faktor × Verbrennungs-Stapel des Gegners */
  | { type: 'damagePerEnemyBurn'; factor: Scaled }
  /** Verdoppelt das Gift des Gegners, höchstens um `maxAdded` Stapel */
  | { type: 'doubleEnemyPoison'; maxAdded: Scaled }
  /** Benachbarte aktive Items erhalten Hast (laden doppelt so schnell) für X Sekunden */
  | { type: 'hasteNeighbors'; seconds: Scaled }
  /** Benachbarte aktive Items laden sofort um X Sekunden */
  | { type: 'chargeNeighbors'; seconds: Scaled }
  /** Alle benachbarten aktiven Items lösen sofort aus */
  | { type: 'triggerNeighbors' };

/** Dauerhafte oder reaktive Eigenschaften (vor allem bei passiven Items). */
export type Passive =
  /** Wenn ein Item in `source` mit dem Tag `direction` auslöst: führe `effects` aus */
  | { type: 'onActivate'; source: 'neighbors' | 'left'; direction?: Direction; effects: readonly Effect[] }
  /** Benachbarte Items laden X % schneller */
  | { type: 'neighborSpeed'; percent: Scaled }
  /** Das Item rechts daneben hat Multicast +N */
  | { type: 'multicastRight'; amount: Scaled }
  /** Dieses Item lädt um X Sekunden, wenn die Verbrennung des Gegners Schaden macht */
  | { type: 'chargeOnEnemyBurnTick'; seconds: Scaled }
  /** Einmal pro Kampf, wenn die eigenen HP unter `threshold` (Anteil) fallen: Heilung und alle eigenen Items der Richtung lösen aus */
  | { type: 'lowHpOnce'; threshold: number; heal: Scaled; triggerDirection: Direction };

export interface ItemDef {
  id: string;
  name: string;
  direction: Direction;
  /** Cooldown in Sekunden; null = passives Item (lädt nicht) */
  cooldown: number | null;
  effects: readonly Effect[];
  passives: readonly Passive[];
  /** Tooltip-Text (Bronze-Werte) */
  description: string;
}

export type PerkId = 'giftmischer' | 'brandstifter' | 'feinmechaniker' | 'dicke_haut' | 'haendler' | 'erster_schlag';

export interface PlacedItem {
  defId: string;
  level: Level;
  /** Spalte, 0 = ganz links */
  x: number;
  /** Reihe, 0 = ganz oben */
  y: number;
}

/** Ein gespeicherter Build. Reine Daten, damit er später als „Geist“ gespeichert werden kann. */
export interface Build {
  name: string;
  /** Rundennummer (bestimmt die Start-HP) */
  round: number;
  perks: readonly PerkId[];
  items: readonly PlacedItem[];
}

/** Grundregeln des Kampfs (Werte in src/data/rules.ts). */
export interface CombatRules {
  /** Dauer eines Ticks in Millisekunden */
  tickMs: number;
  gridColumns: number;
  gridRows: number;
  baseHp: number;
  hpPerRound: number;
  /** Faktor je Stufe [Bronze, Silber, Gold, Diamant] */
  levelMultipliers: readonly [number, number, number, number];
  /** Gift-Schaden alle X ms */
  poisonIntervalMs: number;
  /** Verbrennungs-Schaden alle X ms */
  burnIntervalMs: number;
  /** Wie viele Stapel Verbrennung nach jedem Verbrennungs-Schaden verloren gehen */
  burnDecay: number;
  /** Ab hier Erschöpfung (ms) */
  fatigueStartMs: number;
  fatigueIntervalMs: number;
  /** Ein Item löst pro Tick höchstens so oft aus */
  maxActivationsPerItemPerTick: number;
  /** Maximale Länge einer Trigger-Kette */
  maxChainSteps: number;
  /** Sicherheitsgrenze: danach Unentschieden */
  maxBattleMs: number;
}

export interface PerkRules {
  giftmischerBonus: number;
  /** Verbrennung tickt so viel % schneller */
  brandstifterPercent: number;
  feinmechanikerPercent: number;
  dickeHautHp: number;
  /** Start-Aufladung in % */
  ersterSchlagPercent: number;
}

export type LogKind = 'start' | 'activate' | 'damage' | 'heal' | 'shield' | 'poison' | 'burn' | 'haste' | 'charge' | 'statusTick' | 'fatigue' | 'special' | 'limit' | 'end';

export interface LogEntry {
  /** Zeit in Millisekunden */
  timeMs: number;
  side: Side | null;
  kind: LogKind;
  text: string;
}

export interface FighterSnapshot {
  name: string;
  maxHp: number;
  hp: number;
  shield: number;
  poison: number;
  burn: number;
}

/** Zustand eines Items am Ende eines Ticks (für die Kampfanzeige). */
export interface ItemFrame {
  x: number;
  y: number;
  /** Aufladung 0 … 1 (passive Items: 0) */
  charge: number;
  /** Wie oft das Item in diesem Tick ausgelöst hat */
  activations: number;
  hasted: boolean;
}

/** Zustand beider Kämpfer am Ende eines Ticks (für die Kampfanzeige). */
export interface Frame {
  timeMs: number;
  fighters: [FighterSnapshot & { items: ItemFrame[] }, FighterSnapshot & { items: ItemFrame[] }];
}

export interface BattleResult {
  /** 0 oder 1 = Gewinner, 'draw' = Unentschieden */
  winner: Side | 'draw';
  durationMs: number;
  fighters: [FighterSnapshot, FighterSnapshot];
  log: LogEntry[];
  /** Nur wenn mit `recordFrames` simuliert: ein Eintrag pro Tick (inkl. Start) */
  frames?: Frame[];
}
