// Erzeugt Bot-Gegner für eine Runde aus den Archetypen in src/data/bots.ts.
import { BOT_ARCHETYPES, type BotArchetype } from '../data/bots';
import { RUN_RULES } from '../data/economy';
import type { Build, Level, PerkId } from '../engine/types';
import { incomeForRound, isSlotOpen, priceOf, shopLevelsForRound, slotIndex } from './rules';

/** Gesamtes Gold, das ein Spieler bis einschließlich dieser Runde bekommen hat. */
export function totalGoldUntil(round: number): number {
  let total = 0;
  for (let r = 1; r <= round; r++) total += incomeForRound(r, []);
  return total;
}

/** Kosten, um ein Item von Stufe `level` auf die nächste Stufe zu bringen (eine weitere Kopie derselben Stufe). */
function upgradeCost(level: Level, round: number): number {
  const fromBronze = priceOf(1) * 2 ** (level - 1);
  return shopLevelsForRound(round).includes(level) ? Math.min(priceOf(level), fromBronze) : fromBronze;
}

export function botBuild(archetype: BotArchetype, round: number): Build {
  let gold = Math.floor(totalGoldUntil(round) * archetype.goldShare);
  const items: { defId: string; level: Level; x: number; y: number }[] = [];

  for (const [defId, x, y] of archetype.placements) {
    if (gold < priceOf(1)) break;
    if (!isSlotOpen(slotIndex(x, y), round)) continue;
    items.push({ defId, level: 1, x, y });
    gold -= priceOf(1);
  }

  // Rest-Gold: reihum aufwerten, bis nichts mehr geht
  let upgraded = true;
  while (upgraded) {
    upgraded = false;
    for (const item of items) {
      if (item.level >= 4) continue;
      const cost = upgradeCost(item.level, round);
      if (gold < cost) continue;
      gold -= cost;
      item.level = (item.level + 1) as Level;
      upgraded = true;
    }
  }

  const perks: PerkId[] = archetype.perks.slice(0, RUN_RULES.perkAfterRounds.filter((r) => r < round).length);
  return { name: archetype.name, round, perks, items };
}

/** Die 3 Bot-Gegner einer Runde */
export function botsForRound(round: number): Build[] {
  return BOT_ARCHETYPES.map((a) => botBuild(a, round));
}
