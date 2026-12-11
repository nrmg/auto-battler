// Hilfsfunktionen für die Item-Darstellung.
import { DEFAULT_CONFIG } from '../data/config';
import type { ItemDef } from '../engine/types';

export const DIRECTION_NAMES = { neutral: 'Neutral', gift: 'Gift', feuer: 'Feuer', uhrwerk: 'Uhrwerk' } as const;
export const LEVEL_FACTORS = ['×1', '×2', '×3', '×5'];

export function itemDef(defId: string): ItemDef {
  const def = DEFAULT_CONFIG.items.get(defId);
  if (!def) throw new Error(`Unbekanntes Item ${defId}`);
  return def;
}

