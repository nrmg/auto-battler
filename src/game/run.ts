// Spielzustand eines Runs und alle Aktionen (kaufen, verkaufen, bewegen, kombinieren, neu würfeln, einfrieren, kämpfen).
// Jede Aktion gibt einen NEUEN Zustand zurück und ändert den alten nicht. Ungültige Aktionen werfen einen GameError
// mit einer verständlichen Meldung. So bleibt die Logik testbar und unabhängig von der Oberfläche.

import { DEFAULT_CONFIG } from '../data/config';
import { PERKS, RUN_RULES } from '../data/economy';
import { ITEMS } from '../data/items';
import { simulate, type SimulationConfig } from '../engine/simulate';
import type { BattleResult, Build, Level, PerkId } from '../engine/types';
import { botsForRound } from './bots';
import { Rng } from './rng';
import { GRID_SIZE, incomeForRound, isSlotOpen, priceOf, sellPriceOf, shopLevelsForRound, slotCoords } from './rules';

export class GameError extends Error {}

export interface OwnedItem {
  uid: number;
  defId: string;
  level: Level;
}

export interface ShopOffer {
  defId: string;
  level: Level;
  frozen: boolean;
}

export type Slot = { area: 'grid'; index: number } | { area: 'storage'; index: number };

export interface FightRecord {
  round: number;
  opponent: string;
  result: 'win' | 'loss' | 'draw';
}

export interface RunState {
  rngState: number;
  phase: 'shop' | 'perk' | 'won' | 'lost';
  round: number;
  lives: number;
  wins: number;
  gold: number;
  /** Länge 15, Index = Reihe × 5 + Spalte */
  grid: (OwnedItem | null)[];
  storage: (OwnedItem | null)[];
  /** null = Angebot schon gekauft */
  shop: (ShopOffer | null)[];
  perks: PerkId[];
  /** Perks zur Auswahl (nur in Phase „perk“) */
  perkChoices: PerkId[];
  nextUid: number;
  history: FightRecord[];
}

export interface FightOutcome {
  state: RunState;
  battle: BattleResult;
  player: Build;
  opponent: Build;
}

// ---------- Hilfsfunktionen ----------

function rollShop(state: RunState, rng: Rng): (ShopOffer | null)[] {
  const levels = shopLevelsForRound(state.round);
  return Array.from({ length: RUN_RULES.shopSize }, (_, i) => {
    const old = state.shop[i];
    if (old && old.frozen) return old;
    return { defId: rng.pick(ITEMS).id, level: rng.pick(levels), frozen: false };
  });
}

function getSlot(state: RunState, slot: Slot): OwnedItem | null {
  const list = slot.area === 'grid' ? state.grid : state.storage;
  if (!Number.isInteger(slot.index) || slot.index < 0 || slot.index >= list.length) throw new GameError('Diesen Platz gibt es nicht.');
  return list[slot.index];
}

function setSlot(state: RunState, slot: Slot, item: OwnedItem | null): void {
  (slot.area === 'grid' ? state.grid : state.storage)[slot.index] = item;
}

function assertUsable(state: RunState, slot: Slot): void {
  getSlot(state, slot);
  if (slot.area === 'grid' && !isSlotOpen(slot.index, state.round)) throw new GameError('Dieser Platz ist noch gesperrt.');
}

function assertShopPhase(state: RunState): void {
  if (state.phase !== 'shop') throw new GameError(state.phase === 'perk' ? 'Wähle zuerst einen Perk.' : 'Der Run ist vorbei.');
}

const copy = (state: RunState): RunState => ({
  ...state,
  grid: [...state.grid],
  storage: [...state.storage],
  shop: state.shop.map((o) => (o ? { ...o } : null)),
  perks: [...state.perks],
  perkChoices: [...state.perkChoices],
  history: [...state.history],
});

const canCombine = (a: OwnedItem | ShopOffer, b: OwnedItem) => a.defId === b.defId && a.level === b.level && b.level < 4;

// ---------- Aktionen ----------

export function newRun(seed: number): RunState {
  const state: RunState = {
    rngState: seed | 0,
    phase: 'shop',
    round: 1,
    lives: RUN_RULES.startLives,
    wins: 0,
    gold: incomeForRound(1, []),
    grid: Array(GRID_SIZE).fill(null),
    storage: Array(RUN_RULES.storageSlots).fill(null),
    shop: Array(RUN_RULES.shopSize).fill(null),
    perks: [],
    perkChoices: [],
    nextUid: 1,
    history: [],
  };
  const rng = new Rng(state.rngState);
  state.shop = rollShop(state, rng);
  state.rngState = rng.state;
  return state;
}

/** Erster freier Platz: zuerst offene Grid-Plätze (unten links beginnend), dann das Lager. */
export function firstFreeSlot(state: RunState): Slot | null {
  const order = Array.from({ length: GRID_SIZE }, (_, i) => i).sort((a, b) => slotCoords(b)[1] - slotCoords(a)[1] || a - b);
  for (const index of order) if (isSlotOpen(index, state.round) && !state.grid[index]) return { area: 'grid', index };
  const s = state.storage.findIndex((i) => !i);
  return s >= 0 ? { area: 'storage', index: s } : null;
}

/** Kauft ein Angebot. Ziel leer: Item wird abgelegt. Ziel mit gleichem Item gleicher Stufe: wird kombiniert. */
export function buy(state: RunState, shopIndex: number, target?: Slot): RunState {
  assertShopPhase(state);
  const offer = state.shop[shopIndex];
  if (!offer) throw new GameError('Dieses Angebot gibt es nicht mehr.');
  const price = priceOf(offer.level);
  if (state.gold < price) throw new GameError(`Nicht genug Gold (kostet ${price}).`);
  const slot = target ?? firstFreeSlot(state);
  if (!slot) throw new GameError('Kein freier Platz mehr. Verkaufe oder kombiniere zuerst ein Item.');
  assertUsable(state, slot);

  const next = copy(state);
  const existing = getSlot(next, slot);
  if (existing && !canCombine(offer, existing)) throw new GameError('Der Platz ist belegt.');
  next.gold -= price;
  next.shop[shopIndex] = null;
  if (existing) {
    setSlot(next, slot, { ...existing, level: (existing.level + 1) as Level });
  } else {
    setSlot(next, slot, { uid: next.nextUid++, defId: offer.defId, level: offer.level });
  }
  return next;
}

/** Verschiebt ein Item. Ziel leer: verschieben. Gleiches Item gleicher Stufe: kombinieren. Sonst: tauschen. */
export function move(state: RunState, from: Slot, to: Slot): RunState {
  assertShopPhase(state);
  if (from.area === to.area && from.index === to.index) return state;
  assertUsable(state, from);
  assertUsable(state, to);
  const next = copy(state);
  const item = getSlot(next, from);
  if (!item) throw new GameError('Auf diesem Platz liegt kein Item.');
  const other = getSlot(next, to);
  if (other && canCombine(item, other)) {
    setSlot(next, to, { ...other, level: (other.level + 1) as Level });
    setSlot(next, from, null);
  } else {
    setSlot(next, to, item);
    setSlot(next, from, other);
  }
  return next;
}

export function sell(state: RunState, slot: Slot): RunState {
  assertShopPhase(state);
  const next = copy(state);
  const item = getSlot(next, slot);
  if (!item) throw new GameError('Auf diesem Platz liegt kein Item.');
  next.gold += sellPriceOf(item.level);
  setSlot(next, slot, null);
  return next;
}

export function reroll(state: RunState): RunState {
  assertShopPhase(state);
  if (state.gold < RUN_RULES.rerollCost) throw new GameError(`Nicht genug Gold (Neu würfeln kostet ${RUN_RULES.rerollCost}).`);
  const next = copy(state);
  next.gold -= RUN_RULES.rerollCost;
  const rng = new Rng(next.rngState);
  next.shop = rollShop(next, rng);
  next.rngState = rng.state;
  return next;
}

export function toggleFreeze(state: RunState, shopIndex: number): RunState {
  assertShopPhase(state);
  const offer = state.shop[shopIndex];
  if (!offer) throw new GameError('Dieses Angebot gibt es nicht mehr.');
  const next = copy(state);
  next.shop[shopIndex] = { ...offer, frozen: !offer.frozen };
  return next;
}

export function choosePerk(state: RunState, perk: PerkId): RunState {
  if (state.phase !== 'perk') throw new GameError('Gerade gibt es keinen Perk zu wählen.');
  if (!state.perkChoices.includes(perk)) throw new GameError('Dieser Perk steht nicht zur Auswahl.');
  const next = copy(state);
  next.perks.push(perk);
  next.perkChoices = [];
  next.phase = 'shop';
  if (perk === 'haendler') next.gold += RUN_RULES.haendlerGold; // gilt schon für die laufende Runde
  return next;
}

/** Der aktuelle Build des Spielers (nur Items im Grid zählen im Kampf). */
export function playerBuild(state: RunState, name = 'Du'): Build {
  const items = state.grid.flatMap((item, index) => {
    if (!item) return [];
    const [x, y] = slotCoords(index);
    return [{ defId: item.defId, level: item.level, x, y }];
  });
  return { name, round: state.round, perks: state.perks, items };
}

/** Kampf gegen einen zufälligen Bot der Runde. Danach: nächste Runde, neues Gold, neuer Shop, ggf. Perk-Wahl. */
export function fight(state: RunState, config: SimulationConfig = DEFAULT_CONFIG): FightOutcome {
  assertShopPhase(state);
  const next = copy(state);
  const rng = new Rng(next.rngState);
  const player = playerBuild(next);
  const opponent = rng.pick(botsForRound(next.round));
  const battle = simulate(player, opponent, config, { recordFrames: true });

  const result: FightRecord['result'] = battle.winner === 'draw' ? 'draw' : battle.winner === 0 ? 'win' : 'loss';
  next.history.push({ round: next.round, opponent: opponent.name, result });
  if (result === 'win') next.wins++;
  if (result === 'loss') next.lives--;

  if (next.wins >= RUN_RULES.winsForVictory) {
    next.phase = 'won';
  } else if (next.lives <= 0) {
    next.phase = 'lost';
  } else {
    const finishedRound = next.round;
    next.round++;
    next.shop = rollShop(next, rng);
    if (RUN_RULES.perkAfterRounds.includes(finishedRound)) {
      const available = PERKS.map((p) => p.id);
      next.perkChoices = rng.sample(available, RUN_RULES.perkChoices);
      next.phase = 'perk';
    }
    next.gold += incomeForRound(next.round, next.perks);
  }
  next.rngState = rng.state;
  return { state: next, battle, player, opponent };
}
