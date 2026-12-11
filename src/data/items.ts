// Die 18 Items des MVP (Design-Dokument, Stand 11.12.2026).
// Einzelne Zahl = Bronze-Wert, skaliert automatisch (Silber ×2, Gold ×3, Diamant ×5).
// Liste [Bronze, Silber, Gold, Diamant] = Ausnahme mit festen Werten je Stufe.

import type { ItemDef } from '../engine/types';

export const ITEMS: readonly ItemDef[] = [
  // ---------- Neutral ----------
  {
    id: 'rostiges_schwert',
    name: 'Rostiges Schwert',
    direction: 'neutral',
    cooldown: 4,
    effects: [{ type: 'damage', amount: 5 }],
    passives: [],
    description: '5 Schaden',
  },
  {
    id: 'holzschild',
    name: 'Holzschild',
    direction: 'neutral',
    cooldown: 5,
    effects: [{ type: 'shield', amount: 6 }],
    passives: [],
    description: '+6 Schild',
  },
  {
    id: 'heiltrank',
    name: 'Heiltrank',
    direction: 'neutral',
    cooldown: 6,
    effects: [{ type: 'heal', amount: 8 }],
    passives: [],
    description: '8 Heilung',
  },

  // ---------- Gift ----------
  {
    id: 'giftdolch',
    name: 'Giftdolch',
    direction: 'gift',
    cooldown: 3,
    effects: [
      { type: 'damage', amount: 2 },
      { type: 'poison', amount: 1 },
    ],
    passives: [],
    description: '2 Schaden und 1 Gift',
  },
  {
    id: 'spinnenglas',
    name: 'Spinnenglas',
    direction: 'gift',
    cooldown: 5,
    effects: [{ type: 'poison', amount: 3 }],
    passives: [],
    description: '3 Gift',
  },
  {
    id: 'schlangenstab',
    name: 'Schlangenstab',
    direction: 'gift',
    cooldown: 6,
    effects: [{ type: 'damagePerEnemyPoison', factor: 1 }],
    passives: [],
    description: 'Schaden in Höhe der Gift-Stapel des Gegners',
  },
  {
    id: 'kroetenamulett',
    name: 'Krötenamulett',
    direction: 'gift',
    cooldown: null,
    effects: [],
    passives: [{ type: 'onActivate', source: 'neighbors', direction: 'gift', effects: [{ type: 'poison', amount: 1 }] }],
    description: 'Benachbarte Gift-Items geben bei jeder Auslösung +1 Gift zusätzlich',
  },
  {
    id: 'seuchenkessel',
    name: 'Seuchenkessel',
    direction: 'gift',
    cooldown: 10,
    effects: [{ type: 'doubleEnemyPoison', maxAdded: 10 }],
    passives: [],
    description: 'Verdoppelt das Gift des Gegners (höchstens +10 Stapel)',
  },

  // ---------- Feuer ----------
  {
    id: 'fackel',
    name: 'Fackel',
    direction: 'feuer',
    cooldown: 3,
    effects: [{ type: 'burn', amount: 2 }],
    passives: [],
    description: '2 Verbrennung',
  },
  {
    id: 'feuerbombe',
    name: 'Feuerbombe',
    direction: 'feuer',
    cooldown: 6,
    effects: [
      { type: 'damage', amount: 8 },
      { type: 'burn', amount: 3 },
    ],
    passives: [],
    description: '8 Schaden und 3 Verbrennung',
  },
  {
    id: 'blasebalg',
    name: 'Blasebalg',
    direction: 'feuer',
    cooldown: null,
    effects: [],
    passives: [{ type: 'onActivate', source: 'neighbors', direction: 'feuer', effects: [{ type: 'burn', amount: 1 }] }],
    description: 'Wenn ein benachbartes Feuer-Item auslöst: +1 Verbrennung',
  },
  {
    id: 'lavaherz',
    name: 'Lavaherz',
    direction: 'feuer',
    cooldown: 5,
    effects: [{ type: 'damagePerEnemyBurn', factor: 2 }],
    // Die 0,2 s skalieren nicht mit der Stufe (Annahme, siehe README „Annahmen“)
    passives: [{ type: 'chargeOnEnemyBurnTick', seconds: [0.2, 0.2, 0.2, 0.2] }],
    description: 'Schaden in Höhe von 2 × Verbrennung des Gegners; jeder Verbrennungs-Tick lädt es um 0,2 s (auf jeder Stufe)',
  },
  {
    id: 'phoenixfeder',
    name: 'Phönixfeder',
    direction: 'feuer',
    cooldown: null,
    effects: [],
    passives: [{ type: 'lowHpOnce', threshold: 0.3, heal: 20, triggerDirection: 'feuer' }],
    description: 'Einmal pro Kampf unter 30 % HP: 20 Heilung und alle eigenen Feuer-Items lösen sofort aus',
  },

  // ---------- Uhrwerk ----------
  {
    id: 'zahnrad',
    name: 'Zahnrad',
    direction: 'uhrwerk',
    cooldown: null,
    effects: [],
    passives: [{ type: 'neighborSpeed', percent: [15, 25, 35, 50] }],
    description: 'Benachbarte Items laden 15 % schneller (Silber 25 %, Gold 35 %, Diamant 50 %)',
  },
  {
    id: 'sanduhr',
    name: 'Sanduhr',
    direction: 'uhrwerk',
    cooldown: 7,
    effects: [{ type: 'hasteNeighbors', seconds: 2 }],
    passives: [],
    description: 'Benachbarte Items erhalten 2 s Hast',
  },
  {
    id: 'spiegelprisma',
    name: 'Spiegelprisma',
    direction: 'uhrwerk',
    cooldown: null,
    effects: [],
    passives: [{ type: 'multicastRight', amount: [1, 1, 2, 3] }],
    description: 'Das Item rechts daneben hat Multicast +1 (Gold +2, Diamant +3)',
  },
  {
    id: 'aufziehschluessel',
    name: 'Aufziehschlüssel',
    direction: 'uhrwerk',
    cooldown: null,
    effects: [],
    passives: [{ type: 'onActivate', source: 'left', effects: [{ type: 'chargeNeighbors', seconds: 0.5 }] }],
    description: 'Wenn das Item links daneben auslöst: alle Nachbarn laden um 0,5 s',
  },
  {
    id: 'kettenreaktor',
    name: 'Kettenreaktor',
    direction: 'uhrwerk',
    cooldown: 8,
    effects: [{ type: 'triggerNeighbors' }],
    passives: [],
    description: 'Alle benachbarten aktiven Items lösen sofort aus',
  },
];

export const ITEMS_BY_ID: ReadonlyMap<string, ItemDef> = new Map(ITEMS.map((item) => [item.id, item]));
