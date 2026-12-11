// Bot-Gegner für den MVP: 3 Archetypen (je eine Synergie-Richtung).
// Für jede Runde wird daraus ein Build erzeugt (src/game/bots.ts): Items in der Reihenfolge der Liste kaufen,
// solange Gold und offene Plätze reichen, danach mit dem Rest-Gold reihum aufwerten.
import type { PerkId } from '../engine/types';

export interface BotArchetype {
  name: string;
  /** Wunsch-Aufstellung in Kauf-Reihenfolge: [Item, Spalte, Reihe] */
  placements: readonly (readonly [string, number, number])[];
  /** Perks, die der Bot nach Runde 3, 6 und 9 nimmt */
  perks: readonly PerkId[];
  /** Anteil des Golds, den der Bot nutzt (1 = alles). Zum Einstellen der Schwierigkeit. */
  goldShare: number;
}

export const BOT_ARCHETYPES: readonly BotArchetype[] = [
  {
    name: 'Giftmischerin',
    placements: [
      ['giftdolch', 0, 2],
      ['spinnenglas', 2, 2],
      ['kroetenamulett', 1, 2],
      ['holzschild', 2, 1],
      ['schlangenstab', 1, 1],
      ['heiltrank', 4, 2],
      ['seuchenkessel', 3, 2],
      ['zahnrad', 3, 1],
      ['spinnenglas', 0, 1],
      ['giftdolch', 4, 1],
      ['kroetenamulett', 1, 0],
      ['spinnenglas', 0, 0],
      ['giftdolch', 2, 0],
      ['rostiges_schwert', 3, 0],
      ['holzschild', 4, 0],
    ],
    perks: ['giftmischer', 'dicke_haut', 'feinmechaniker'],
    goldShare: 1,
  },
  {
    name: 'Feuerteufel',
    placements: [
      ['feuerbombe', 1, 2],
      ['fackel', 3, 2],
      ['blasebalg', 2, 2],
      ['lavaherz', 2, 1],
      ['holzschild', 4, 2],
      ['spiegelprisma', 0, 2],
      ['heiltrank', 3, 1],
      ['zahnrad', 1, 1],
      ['rostiges_schwert', 0, 1],
      ['fackel', 4, 1],
      ['phoenixfeder', 2, 0],
      ['fackel', 3, 0],
      ['sanduhr', 1, 0],
      ['holzschild', 0, 0],
      ['feuerbombe', 4, 0],
    ],
    perks: ['brandstifter', 'dicke_haut', 'erster_schlag'],
    goldShare: 1,
  },
  {
    name: 'Uhrmacher',
    placements: [
      ['rostiges_schwert', 4, 2],
      ['giftdolch', 0, 2],
      ['kettenreaktor', 1, 2],
      ['spinnenglas', 2, 2],
      ['aufziehschluessel', 3, 2],
      ['zahnrad', 1, 1],
      ['sanduhr', 2, 1],
      ['holzschild', 3, 1],
      ['rostiges_schwert', 0, 1],
      ['heiltrank', 4, 1],
      ['spiegelprisma', 0, 0],
      ['fackel', 1, 0],
      ['feuerbombe', 2, 0],
      ['giftdolch', 3, 0],
      ['holzschild', 4, 0],
    ],
    perks: ['feinmechaniker', 'erster_schlag', 'dicke_haut'],
    goldShare: 1,
  },
];
