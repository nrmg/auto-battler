// Standard-Konfiguration für die Kampf-Simulation: alle Items und Regeln aus den Daten-Dateien.
import type { SimulationConfig } from '../engine/simulate';
import { ITEMS_BY_ID } from './items';
import { COMBAT_RULES, PERK_RULES } from './rules';

export const DEFAULT_CONFIG: SimulationConfig = {
  items: ITEMS_BY_ID,
  rules: COMBAT_RULES,
  perks: PERK_RULES,
};
