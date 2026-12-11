import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../data/config';
import { RUN_RULES } from '../data/economy';
import { validateBuild } from '../engine/simulate';
import { botsForRound } from './bots';
import { Rng } from './rng';
import { GRID_SIZE, incomeForRound, isSlotOpen, openSlotCount, shopLevelsForRound, slotIndex } from './rules';
import { buy, choosePerk, fight, firstFreeSlot, GameError, move, newRun, reroll, sell, toggleFreeze, type RunState } from './run';

/** Legt ein bestimmtes Angebot in den Shop (für gezielte Tests). */
function withOffer(state: RunState, index: number, defId: string, level: 1 | 2 | 3 = 1): RunState {
  const shop = [...state.shop];
  shop[index] = { defId, level, frozen: false };
  return { ...state, shop };
}

const grid = (x: number, y: number) => ({ area: 'grid' as const, index: slotIndex(x, y) });
const storage = (index: number) => ({ area: 'storage' as const, index });

describe('Regeln', () => {
  it('8 offene Plätze zu Beginn, 10 ab Runde 5, 15 ab Runde 9', () => {
    expect(openSlotCount(1)).toBe(8);
    expect(openSlotCount(4)).toBe(8);
    expect(openSlotCount(5)).toBe(10);
    expect(openSlotCount(9)).toBe(15);
    expect(isSlotOpen(slotIndex(0, 2), 1)).toBe(true);
    expect(isSlotOpen(slotIndex(0, 1), 1)).toBe(false);
    expect(isSlotOpen(slotIndex(2, 0), 8)).toBe(false);
  });
  it('Gold: 10 pro Runde, ab Runde 5: 12, Händler +2', () => {
    expect(incomeForRound(4, [])).toBe(10);
    expect(incomeForRound(5, [])).toBe(12);
    expect(incomeForRound(1, ['haendler'])).toBe(12);
  });
  it('Shop-Stufen: Runde 1–3 Bronze, ab 4 Silber, ab 7 Gold', () => {
    expect(shopLevelsForRound(3)).toEqual([1]);
    expect(shopLevelsForRound(4)).toEqual([1, 2]);
    expect(shopLevelsForRound(7)).toEqual([1, 2, 3]);
  });
  it('Zufall ist mit gleichem Startwert immer gleich', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    expect(Array.from({ length: 5 }, () => a.next())).toEqual(Array.from({ length: 5 }, () => b.next()));
  });
});

describe('Run-Start', () => {
  it('5 Leben, 0 Siege, 10 Gold, 5 Angebote (nur Bronze), leeres Grid und Lager', () => {
    const s = newRun(1);
    expect(s).toMatchObject({ phase: 'shop', round: 1, lives: 5, wins: 0, gold: 10 });
    expect(s.shop).toHaveLength(5);
    expect(s.shop.every((o) => o && o.level === 1)).toBe(true);
    expect(s.grid).toHaveLength(GRID_SIZE);
    expect(s.storage).toHaveLength(4);
  });
});

describe('Shop', () => {
  it('Kaufen kostet 3 Gold (Bronze) und legt das Item ab', () => {
    const s = buy(withOffer(newRun(1), 0, 'fackel'), 0, grid(0, 2));
    expect(s.gold).toBe(7);
    expect(s.grid[slotIndex(0, 2)]).toMatchObject({ defId: 'fackel', level: 1 });
    expect(s.shop[0]).toBeNull();
  });
  it('ohne Ziel wird der erste freie Platz genutzt (unten links)', () => {
    const s = buy(withOffer(newRun(1), 0, 'fackel'), 0);
    expect(s.grid[slotIndex(0, 2)]?.defId).toBe('fackel');
  });
  it('ändert den alten Zustand nicht', () => {
    const before = withOffer(newRun(1), 0, 'fackel');
    const snapshot = JSON.stringify(before);
    buy(before, 0, grid(0, 2));
    expect(JSON.stringify(before)).toBe(snapshot);
  });
  it('zu wenig Gold, gesperrter Platz und belegter Platz werden abgelehnt', () => {
    const s = withOffer(newRun(1), 0, 'fackel');
    expect(() => buy({ ...s, gold: 2 }, 0)).toThrow(GameError);
    expect(() => buy(s, 0, grid(0, 0))).toThrow(/gesperrt/);
    const placed = buy(withOffer(s, 1, 'holzschild'), 1, grid(0, 2));
    expect(() => buy(placed, 0, grid(0, 2))).toThrow(/belegt/);
  });
  it('Kaufen auf ein gleiches Item kombiniert zur nächsten Stufe', () => {
    let s = withOffer(withOffer(newRun(1), 0, 'fackel'), 1, 'fackel');
    s = buy(s, 0, grid(0, 2));
    s = buy(s, 1, grid(0, 2));
    expect(s.grid[slotIndex(0, 2)]).toMatchObject({ defId: 'fackel', level: 2 });
    expect(s.gold).toBe(4);
  });
  it('Neu würfeln kostet 1 Gold und behält eingefrorene Angebote', () => {
    let s = toggleFreeze(withOffer(newRun(1), 2, 'lavaherz'), 2);
    s = reroll(s);
    expect(s.gold).toBe(9);
    expect(s.shop[2]).toMatchObject({ defId: 'lavaherz', frozen: true });
    expect(() => reroll({ ...s, gold: 0 })).toThrow(GameError);
  });
  it('Eingefrorenes Angebot bleibt in der nächsten Runde', () => {
    const s = toggleFreeze(withOffer(newRun(1), 4, 'seuchenkessel'), 4);
    const after = fight(s).state;
    expect(after.shop[4]).toMatchObject({ defId: 'seuchenkessel', frozen: true });
  });
  it('Verkaufen gibt den halben Kaufpreis (abgerundet)', () => {
    let s = buy(withOffer(newRun(1), 0, 'fackel'), 0, grid(0, 2));
    s = sell(s, grid(0, 2));
    expect(s.gold).toBe(7 + 1);
    expect(s.grid[slotIndex(0, 2)]).toBeNull();
  });
});

describe('Grid und Lager', () => {
  it('Verschieben, Tauschen und Kombinieren', () => {
    let s = withOffer(withOffer(withOffer(newRun(1), 0, 'fackel'), 1, 'fackel'), 2, 'holzschild');
    s = buy(s, 0, grid(0, 2));
    s = buy(s, 1, storage(0));
    s = buy(s, 2, grid(1, 2));
    // Tauschen
    s = move(s, grid(0, 2), grid(1, 2));
    expect(s.grid[slotIndex(0, 2)]?.defId).toBe('holzschild');
    expect(s.grid[slotIndex(1, 2)]?.defId).toBe('fackel');
    // Kombinieren aus dem Lager
    s = move(s, storage(0), grid(1, 2));
    expect(s.grid[slotIndex(1, 2)]).toMatchObject({ defId: 'fackel', level: 2 });
    expect(s.storage[0]).toBeNull();
    // Verschieben auf leeren Platz
    s = move(s, grid(1, 2), grid(2, 1));
    expect(s.grid[slotIndex(2, 1)]?.level).toBe(2);
  });
  it('Unterschiedliche Stufen werden getauscht, nicht kombiniert', () => {
    let s = withOffer(withOffer(withOffer(newRun(1), 0, 'fackel'), 1, 'fackel'), 2, 'fackel');
    s = buy(s, 0, grid(0, 2));
    s = buy(s, 1, grid(0, 2)); // Silber
    s = buy(s, 2, grid(1, 2)); // Bronze
    s = move(s, grid(1, 2), grid(0, 2));
    expect(s.grid[slotIndex(0, 2)]?.level).toBe(1);
    expect(s.grid[slotIndex(1, 2)]?.level).toBe(2);
  });
  it('Lager hat 4 Plätze, wenn alles voll ist, wird der Kauf abgelehnt', () => {
    let s: RunState = { ...newRun(1), gold: 1000 };
    // jedes Item anders, damit nichts kombiniert wird
    const ids = ['fackel', 'holzschild', 'heiltrank', 'giftdolch', 'spinnenglas', 'schlangenstab', 'kroetenamulett', 'seuchenkessel', 'feuerbombe', 'blasebalg', 'lavaherz', 'zahnrad'];
    for (const id of ids) s = buy(withOffer(s, 0, id), 0);
    expect(s.grid.filter(Boolean)).toHaveLength(8);
    expect(s.storage.filter(Boolean)).toHaveLength(4);
    expect(firstFreeSlot(s)).toBeNull();
    expect(() => buy(withOffer(s, 0, 'sanduhr'), 0)).toThrow(/Kein freier Platz/);
  });
});

describe('Kampf und Run-Ablauf', () => {
  it('nach dem Kampf: nächste Runde, Gold dazu, neuer Shop, Ergebnis im Verlauf', () => {
    const s = newRun(7);
    const { state, battle } = fight(s);
    expect(state.round).toBe(2);
    expect(state.gold).toBe(s.gold + 10);
    expect(state.history).toHaveLength(1);
    expect(battle.frames!.length).toBeGreaterThan(1);
    // leerer Build verliert gegen jeden Bot
    expect(state.history[0].result).toBe('loss');
    expect(state.lives).toBe(4);
  });
  it('nach Runde 3 gibt es 3 Perks zur Auswahl, der Shop ist bis zur Wahl gesperrt', () => {
    let s = newRun(3);
    for (let i = 0; i < 3; i++) s = fight(s).state;
    expect(s.phase).toBe('perk');
    expect(new Set(s.perkChoices).size).toBe(3);
    expect(() => reroll(s)).toThrow(/Perk/);
    const pick = s.perkChoices[0];
    s = choosePerk(s, pick);
    expect(s.phase).toBe('shop');
    expect(s.perks).toEqual([pick]);
  });
  it('0 Leben = Run verloren', () => {
    let s = newRun(5);
    for (let i = 0; i < 5; i++) {
      if (s.phase === 'perk') s = choosePerk(s, s.perkChoices[0]);
      s = fight(s).state;
    }
    expect(s.phase).toBe('lost');
    expect(() => fight(s)).toThrow(GameError);
  });
  it('10 Siege = Run gewonnen', () => {
    let s: RunState = { ...newRun(9), wins: 9 };
    // starker Build: 8 Diamant-Feuerbomben
    s = { ...s, grid: s.grid.map((_, i) => (isSlotOpen(i, 1) ? { uid: i + 100, defId: 'feuerbombe', level: 4 } : null)) };
    s = fight(s).state;
    expect(s.phase).toBe('won');
    expect(s.wins).toBe(10);
  });
  it('ein ganzer Run mit zufälligen Käufen läuft ohne Fehler durch', () => {
    for (let seed = 1; seed <= 20; seed++) {
      let s = newRun(seed);
      let guard = 0;
      while ((s.phase === 'shop' || s.phase === 'perk') && guard++ < 60) {
        if (s.phase === 'perk') {
          s = choosePerk(s, s.perkChoices[0]);
          continue;
        }
        for (let i = 0; i < s.shop.length; i++) {
          try {
            s = buy(s, i);
          } catch (e) {
            if (!(e instanceof GameError)) throw e;
          }
        }
        s = fight(s).state;
      }
      expect(['won', 'lost']).toContain(s.phase);
      expect(s.gold).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('Bot-Gegner', () => {
  it('3 Bots pro Runde, alle Builds gültig für die Runden 1–20', () => {
    for (let round = 1; round <= 20; round++) {
      const bots = botsForRound(round);
      expect(bots).toHaveLength(3);
      for (const b of bots) {
        expect(() => validateBuild(b, DEFAULT_CONFIG)).not.toThrow();
        expect(b.items.length).toBeLessThanOrEqual(openSlotCount(round));
        expect(b.items.every((i) => isSlotOpen(slotIndex(i.x, i.y), round))).toBe(true);
      }
    }
  });
  it('Runde 1: 3 Items à 3 Gold (10 Gold)', () => {
    for (const b of botsForRound(1)) expect(b.items).toHaveLength(3);
  });
  it('Bots bekommen nach Runde 3, 6, 9 je einen Perk', () => {
    expect(botsForRound(3)[0].perks).toHaveLength(0);
    expect(botsForRound(4)[0].perks).toHaveLength(1);
    expect(botsForRound(10)[0].perks).toHaveLength(3);
    expect(RUN_RULES.perkAfterRounds).toEqual([3, 6, 9]);
  });
});
