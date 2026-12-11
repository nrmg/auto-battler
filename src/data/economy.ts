// Run-, Shop- und Wirtschaftsregeln (Design-Dokument, Stand 11.12.2026). Alles Platzhalter zum Balancen.
import type { Level, PerkId } from '../engine/types';

export interface SlotUnlock {
  /** Ab dieser Runde offen */
  fromRound: number;
  /** Plätze als [Spalte, Reihe]; Reihe 0 = oben, 2 = unten */
  slots: readonly (readonly [number, number])[];
}

export const RUN_RULES = {
  startLives: 5,
  winsForVictory: 10,
  /** Gold pro Runde */
  goldPerRound: 10,
  /** Ab dieser Runde gibt es mehr Gold … */
  lateGoldFromRound: 5,
  /** … nämlich so viel */
  lateGoldPerRound: 12,
  /** Perk „Händler“: zusätzliches Gold pro Runde */
  haendlerGold: 2,

  shopSize: 5,
  rerollCost: 1,
  /** Kaufpreis je Stufe [Bronze, Silber, Gold, Diamant]. Diamant gibt es nicht im Shop, der Wert dient nur dem Verkauf (Annahme). */
  prices: [3, 6, 10, 20] as readonly [number, number, number, number],
  /** Welche Stufen der Shop ab welcher Runde anbietet */
  shopLevels: [
    { fromRound: 1, levels: [1] },
    { fromRound: 4, levels: [1, 2] },
    { fromRound: 7, levels: [1, 2, 3] },
  ] as readonly { fromRound: number; levels: readonly Level[] }[],
  storageSlots: 4,

  /**
   * Offene Grid-Plätze. Start: untere Reihe komplett + mittlere Reihe 3 Plätze (= 8).
   * „Nach Runde 4 und 8 öffnen sich weitere Plätze“ – Annahme: ab Runde 5 die ganze mittlere Reihe, ab Runde 9 die obere Reihe.
   */
  slotUnlocks: [
    { fromRound: 1, slots: [[0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [1, 1], [2, 1], [3, 1]] },
    { fromRound: 5, slots: [[0, 1], [4, 1]] },
    { fromRound: 9, slots: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]] },
  ] as readonly SlotUnlock[],

  /** Nach diesen Runden wählt man einen Perk */
  perkAfterRounds: [3, 6, 9] as readonly number[],
  perkChoices: 3,
};

export const PERKS: readonly { id: PerkId; name: string; description: string }[] = [
  { id: 'giftmischer', name: 'Giftmischer', description: 'Jede Gift-Anwendung gibt +1 Gift.' },
  { id: 'brandstifter', name: 'Brandstifter', description: 'Deine Verbrennung tickt 20 % schneller.' },
  { id: 'feinmechaniker', name: 'Feinmechaniker', description: 'Alle Items laden 10 % schneller.' },
  { id: 'dicke_haut', name: 'Dicke Haut', description: '+25 maximale HP.' },
  { id: 'haendler', name: 'Händler', description: '+2 Gold pro Runde.' },
  { id: 'erster_schlag', name: 'Erster Schlag', description: 'Zu Kampfbeginn sind alle Items zu 30 % aufgeladen.' },
];
