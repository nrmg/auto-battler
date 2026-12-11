// Alle Grundregeln an einer Stelle. Werte aus dem Design-Dokument (Stand 11.12.2026), alles Platzhalter zum Balancen.

import type { CombatRules, PerkRules } from '../engine/types';

export const COMBAT_RULES: CombatRules = {
  tickMs: 100, // 1 Tick = 0,1 s
  gridColumns: 5,
  gridRows: 3,
  baseHp: 80, // HP = 80 + 20 × Rundennummer
  hpPerRound: 20,
  levelMultipliers: [1, 2, 3, 5], // Bronze, Silber, Gold, Diamant
  poisonIntervalMs: 1000, // Gift: jede Sekunde
  burnIntervalMs: 500, // Verbrennung: alle 0,5 s
  burnDecay: 1,
  fatigueStartMs: 30_000, // Erschöpfung ab Sekunde 30 …
  fatigueIntervalMs: 1000, // … jede Sekunde 1, 2, 3 … Schaden
  maxActivationsPerItemPerTick: 5,
  maxChainSteps: 20,
  maxBattleMs: 120_000,
};

export const PERK_RULES: PerkRules = {
  giftmischerBonus: 1,
  brandstifterPercent: 20,
  feinmechanikerPercent: 10,
  dickeHautHp: 25,
  ersterSchlagPercent: 30,
};
