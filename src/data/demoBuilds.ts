// Beispiel-Builds mit den „gewollten Kombos“ aus dem Design-Dokument. Nur zum Testen der Engine,
// die echten Bot-Gegner pro Runde kommen mit dem spielbaren Prototyp.
import type { Build } from '../engine/types';

export const DEMO_BUILDS: readonly Build[] = [
  {
    name: 'Feuer-Prisma',
    round: 3,
    perks: [],
    items: [
      { defId: 'spiegelprisma', level: 1, x: 0, y: 2 },
      { defId: 'feuerbombe', level: 1, x: 1, y: 2 },
      { defId: 'blasebalg', level: 1, x: 2, y: 2 },
      { defId: 'lavaherz', level: 1, x: 3, y: 2 },
      { defId: 'holzschild', level: 1, x: 4, y: 2 },
      { defId: 'fackel', level: 1, x: 2, y: 1 },
    ],
  },
  {
    name: 'Giftküche',
    round: 3,
    perks: [],
    items: [
      { defId: 'giftdolch', level: 1, x: 0, y: 2 },
      { defId: 'kroetenamulett', level: 1, x: 1, y: 2 },
      { defId: 'spinnenglas', level: 1, x: 2, y: 2 },
      { defId: 'seuchenkessel', level: 1, x: 3, y: 2 },
      { defId: 'heiltrank', level: 1, x: 4, y: 2 },
      { defId: 'schlangenstab', level: 1, x: 1, y: 1 },
    ],
  },
  {
    name: 'Uhrwerk-Kette',
    round: 3,
    perks: [],
    items: [
      { defId: 'giftdolch', level: 1, x: 0, y: 2 },
      { defId: 'kettenreaktor', level: 1, x: 1, y: 2 },
      { defId: 'spinnenglas', level: 1, x: 2, y: 2 },
      { defId: 'aufziehschluessel', level: 1, x: 3, y: 2 },
      { defId: 'rostiges_schwert', level: 1, x: 4, y: 2 },
      { defId: 'zahnrad', level: 1, x: 1, y: 1 },
    ],
  },
];
