// Abgeleitete Regeln für Runs und Shop (rein rechnerisch, ohne Zustand).
import { RUN_RULES } from '../data/economy';
import { COMBAT_RULES } from '../data/rules';
import type { Level, PerkId } from '../engine/types';

/** Index eines Grid-Platzes: Reihe × Spalten + Spalte */
export const slotIndex = (x: number, y: number) => y * COMBAT_RULES.gridColumns + x;
export const slotCoords = (index: number): [number, number] => [index % COMBAT_RULES.gridColumns, Math.floor(index / COMBAT_RULES.gridColumns)];
export const GRID_SIZE = COMBAT_RULES.gridColumns * COMBAT_RULES.gridRows;

/** Ist der Grid-Platz in dieser Runde offen? */
export function isSlotOpen(index: number, round: number): boolean {
  const [x, y] = slotCoords(index);
  return RUN_RULES.slotUnlocks.some((u) => u.fromRound <= round && u.slots.some(([sx, sy]) => sx === x && sy === y));
}

export function openSlotCount(round: number): number {
  let count = 0;
  for (let i = 0; i < GRID_SIZE; i++) if (isSlotOpen(i, round)) count++;
  return count;
}

/** Gold, das man zu Beginn dieser Runde bekommt */
export function incomeForRound(round: number, perks: readonly PerkId[]): number {
  const base = round >= RUN_RULES.lateGoldFromRound ? RUN_RULES.lateGoldPerRound : RUN_RULES.goldPerRound;
  return base + perks.filter((p) => p === 'haendler').length * RUN_RULES.haendlerGold;
}

/** Welche Stufen der Shop in dieser Runde anbietet */
export function shopLevelsForRound(round: number): readonly Level[] {
  let levels: readonly Level[] = [1];
  for (const entry of RUN_RULES.shopLevels) if (entry.fromRound <= round) levels = entry.levels;
  return levels;
}

export const priceOf = (level: Level) => RUN_RULES.prices[level - 1];
export const sellPriceOf = (level: Level) => Math.floor(priceOf(level) / 2);
