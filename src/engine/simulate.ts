// Deterministische Kampf-Simulation ohne Grafik.
// Gleiche Builds => immer exakt dasselbe Ergebnis (wichtig für Balancing, Tests und Replays).
//
// Ablauf eines Ticks (Design-Dokument „Kampfregeln“):
//  1. Statuseffekte ticken (Gift, Verbrennung) und Erschöpfung
//  2. Alle Items laden auf, volle Items lösen in fester Reihenfolge aus (Reihe für Reihe, links nach rechts)
//  3. Trigger-Ketten werden sofort abgearbeitet
//  4. Erst am Ende des Ticks wird geprüft, wer bei 0 HP oder weniger ist (beide gleichzeitig = Unentschieden)
// Damit keine Seite einen festen Vorteil hat, beginnt in ungeraden Ticks Spieler A, in geraden Ticks Spieler B.

import type {
  BattleResult,
  Build,
  CombatRules,
  Effect,
  FighterSnapshot,
  Frame,
  ItemDef,
  Level,
  LogEntry,
  LogKind,
  PerkId,
  PerkRules,
  Scaled,
  Side,
} from './types';

export const PERK_IDS: readonly PerkId[] = ['giftmischer', 'brandstifter', 'feinmechaniker', 'dicke_haut', 'haendler', 'erster_schlag'];

const LEVEL_NAMES = ['Bronze', 'Silber', 'Gold', 'Diamant'] as const;

/** Zahl mit deutschem Komma, z. B. 0,5 */
const de = (n: number) => String(n).replace('.', ',');

export interface SimulationConfig {
  items: ReadonlyMap<string, ItemDef>;
  rules: CombatRules;
  perks: PerkRules;
}

/** Wert eines Items für seine Stufe. */
export function scaledValue(value: Scaled, level: Level, rules: CombatRules): number {
  if (typeof value === 'number') return value * rules.levelMultipliers[level - 1];
  return value[level - 1];
}

export function levelName(level: Level): string {
  return LEVEL_NAMES[level - 1];
}

/** Start-HP für eine Runde (ohne Perks). */
export function hpForRound(round: number, rules: CombatRules): number {
  return rules.baseHp + rules.hpPerRound * round;
}

/** Prüft einen Build und wirft einen verständlichen Fehler, falls etwas nicht stimmt. */
export function validateBuild(build: Build, config: SimulationConfig): void {
  const { rules, items } = config;
  if (!Number.isInteger(build.round) || build.round < 1) throw new Error(`${build.name}: ungültige Rundennummer ${build.round}`);
  for (const perk of build.perks) {
    if (!PERK_IDS.includes(perk)) throw new Error(`${build.name}: unbekannter Perk "${perk}"`);
  }
  const used = new Set<string>();
  for (const item of build.items) {
    if (!items.has(item.defId)) throw new Error(`${build.name}: unbekanntes Item "${item.defId}"`);
    if (![1, 2, 3, 4].includes(item.level)) throw new Error(`${build.name}: ungültige Stufe ${item.level} bei "${item.defId}"`);
    const inside = Number.isInteger(item.x) && Number.isInteger(item.y) && item.x >= 0 && item.y >= 0 && item.x < rules.gridColumns && item.y < rules.gridRows;
    if (!inside) throw new Error(`${build.name}: "${item.defId}" liegt außerhalb des Grids (Spalte ${item.x}, Reihe ${item.y})`);
    const key = `${item.x},${item.y}`;
    if (used.has(key)) throw new Error(`${build.name}: zwei Items auf demselben Platz (Spalte ${item.x}, Reihe ${item.y})`);
    used.add(key);
  }
}

interface RuntimeItem {
  def: ItemDef;
  level: Level;
  x: number;
  y: number;
  /** Cooldown in ms, null = passiv */
  cooldownMs: number | null;
  /** Aufgeladene Zeit in ms */
  charge: number;
  /** Verbleibende Ticks mit Hast */
  hasteTicks: number;
  /** Ladegeschwindigkeit in Prozent (100 = normal) */
  speedPercent: number;
  /** Zusätzliche Auslösungen pro Auslösung */
  multicast: number;
  activationsThisTick: number;
  limitLoggedThisTick: boolean;
  /** Für „einmal pro Kampf“-Effekte */
  usedOnce: boolean;
}

interface Fighter {
  side: Side;
  name: string;
  maxHp: number;
  hp: number;
  shield: number;
  poison: number;
  burn: number;
  perks: readonly PerkId[];
  burnIntervalMs: number;
  /** In fester Reihenfolge: Reihe für Reihe, links nach rechts */
  items: RuntimeItem[];
}

const isNeighbor = (a: RuntimeItem, b: RuntimeItem) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
const isLeftOf = (left: RuntimeItem, of: RuntimeItem) => left.y === of.y && left.x === of.x - 1;
const countPerk = (f: Fighter, perk: PerkId) => f.perks.filter((p) => p === perk).length;

function createFighter(side: Side, build: Build, config: SimulationConfig): Fighter {
  validateBuild(build, config);
  const { rules, perks } = config;

  const items: RuntimeItem[] = [...build.items]
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((placed) => {
      const def = config.items.get(placed.defId)!;
      return {
        def,
        level: placed.level,
        x: placed.x,
        y: placed.y,
        cooldownMs: def.cooldown === null ? null : Math.round(def.cooldown * 1000),
        charge: 0,
        hasteTicks: 0,
        speedPercent: 100,
        multicast: 0,
        activationsThisTick: 0,
        limitLoggedThisTick: false,
        usedOnce: false,
      };
    });

  const fighter: Fighter = {
    side,
    name: build.name,
    maxHp: hpForRound(build.round, rules),
    hp: 0,
    shield: 0,
    poison: 0,
    burn: 0,
    perks: build.perks,
    burnIntervalMs: rules.burnIntervalMs,
    items,
  };

  fighter.maxHp += countPerk(fighter, 'dicke_haut') * perks.dickeHautHp;
  fighter.hp = fighter.maxHp;

  // Dauerhafte Boni berechnen (Ladegeschwindigkeit, Multicast)
  for (const item of items) {
    item.speedPercent += countPerk(fighter, 'feinmechaniker') * perks.feinmechanikerPercent;
    for (const other of items) {
      for (const passive of other.def.passives) {
        if (passive.type === 'neighborSpeed' && isNeighbor(other, item)) {
          item.speedPercent += scaledValue(passive.percent, other.level, rules);
        }
        if (passive.type === 'multicastRight' && isLeftOf(other, item)) {
          item.multicast += scaledValue(passive.amount, other.level, rules);
        }
      }
    }
    if (item.cooldownMs !== null) {
      item.charge = Math.floor((item.cooldownMs * countPerk(fighter, 'erster_schlag') * perks.ersterSchlagPercent) / 100);
      item.charge = Math.min(item.charge, item.cooldownMs - 1);
    }
  }
  return fighter;
}

function snapshot(f: Fighter): FighterSnapshot {
  return { name: f.name, maxHp: f.maxHp, hp: f.hp, shield: f.shield, poison: f.poison, burn: f.burn };
}

/** Simuliert einen Kampf zwischen zwei Builds. */
export function simulate(buildA: Build, buildB: Build, config: SimulationConfig, options: { recordFrames?: boolean } = {}): BattleResult {
  const { rules, perks } = config;
  const frames: Frame[] | undefined = options.recordFrames ? [] : undefined;
  const recordFrame = () => {
    if (!frames) return;
    const fighterFrame = (f: Fighter) => ({
      ...snapshot(f),
      items: f.items.map((i) => ({
        x: i.x,
        y: i.y,
        charge: i.cooldownMs === null ? 0 : Math.min(1, i.charge / i.cooldownMs),
        activations: i.activationsThisTick,
        hasted: i.hasteTicks > 0,
      })),
    });
    frames.push({ timeMs, fighters: [fighterFrame(fighters[0]), fighterFrame(fighters[1])] });
  };
  const fighters: [Fighter, Fighter] = [createFighter(0, buildA, config), createFighter(1, buildB, config)];
  // Brandstifter: die Verbrennung, die man selbst verteilt, tickt schneller.
  // „20 % schneller“ = Intervall geteilt durch 1,2, gerundet auf ganze Ticks (500 ms → 400 ms)
  for (const f of fighters) {
    const brandstifter = countPerk(fighters[f.side === 0 ? 1 : 0], 'brandstifter');
    if (brandstifter > 0) {
      const faster = rules.burnIntervalMs / (1 + (brandstifter * perks.brandstifterPercent) / 100);
      f.burnIntervalMs = Math.max(1, Math.round(faster / rules.tickMs)) * rules.tickMs;
    }
  }
  const log: LogEntry[] = [];
  let timeMs = 0;

  const write = (side: Side | null, kind: LogKind, text: string) => log.push({ timeMs, side, kind, text });
  const enemyOf = (f: Fighter): Fighter => fighters[f.side === 0 ? 1 : 0];
  const v = (value: Scaled, item: RuntimeItem) => scaledValue(value, item.level, rules);
  const label = (item: RuntimeItem) => `${item.def.name}${item.level > 1 ? ` (${levelName(item.level)})` : ''}`;

  // ---------- HP-Änderungen ----------

  const heal = (f: Fighter, amount: number, source: string) => {
    const healed = Math.max(0, Math.min(amount, f.maxHp - f.hp));
    f.hp += healed;
    write(f.side, 'heal', `${source} heilt ${f.name} um ${healed} → HP ${f.hp}`);
  };

  /** Prüft „einmal pro Kampf unter X % HP“ (Phönixfeder) direkt nach jedem HP-Verlust. */
  const checkLowHp = (f: Fighter, chainStep: number) => {
    for (const item of f.items) {
      for (const passive of item.def.passives) {
        if (passive.type !== 'lowHpOnce' || item.usedOnce) continue;
        if (f.hp >= f.maxHp * passive.threshold) continue;
        item.usedOnce = true;
        write(f.side, 'special', `${label(item)} erwacht (HP unter ${Math.round(passive.threshold * 100)} %)!`);
        heal(f, v(passive.heal, item), label(item));
        for (const target of f.items) {
          if (target.cooldownMs !== null && target.def.direction === passive.triggerDirection) activate(f, target, chainStep + 1);
        }
      }
    }
  };

  /** Normaler Schaden: trifft zuerst den Schild. */
  const dealDamage = (target: Fighter, amount: number, source: string, chainStep: number) => {
    const blocked = Math.min(target.shield, amount);
    target.shield -= blocked;
    const dealt = amount - blocked;
    target.hp -= dealt;
    write(target.side === 0 ? 1 : 0, 'damage', `${source} macht ${amount} Schaden an ${target.name}` + (blocked > 0 ? ` (${blocked} vom Schild geblockt)` : '') + ` → HP ${target.hp}`);
    if (dealt > 0) checkLowHp(target, chainStep);
  };

  // ---------- Aufladen und Auslösen ----------

  /** Lädt ein aktives Item um `ms`; ist es voll, löst es sofort aus und beginnt wieder bei 0. */
  const chargeItem = (f: Fighter, item: RuntimeItem, ms: number, chainStep: number) => {
    if (item.cooldownMs === null) return;
    item.charge += ms;
    if (item.charge >= item.cooldownMs) {
      item.charge = 0;
      activate(f, item, chainStep);
    }
  };

  const applyEffect = (owner: Fighter, item: RuntimeItem, effect: Effect, chainStep: number) => {
    const enemy = enemyOf(owner);
    const name = label(item);
    switch (effect.type) {
      case 'damage':
        dealDamage(enemy, v(effect.amount, item), name, chainStep);
        return;
      case 'shield': {
        const amount = v(effect.amount, item);
        owner.shield += amount;
        write(owner.side, 'shield', `${name} gibt ${owner.name} ${amount} Schild → Schild ${owner.shield}`);
        return;
      }
      case 'heal':
        heal(owner, v(effect.amount, item), name);
        return;
      case 'poison': {
        const amount = v(effect.amount, item) + countPerk(owner, 'giftmischer') * perks.giftmischerBonus;
        enemy.poison += amount;
        write(owner.side, 'poison', `${name} legt ${amount} Gift auf ${enemy.name} → ${enemy.poison} Gift`);
        return;
      }
      case 'burn': {
        const amount = v(effect.amount, item);
        enemy.burn += amount;
        write(owner.side, 'burn', `${name} legt ${amount} Verbrennung auf ${enemy.name} → ${enemy.burn} Verbrennung`);
        return;
      }
      case 'damagePerEnemyPoison':
        dealDamage(enemy, v(effect.factor, item) * enemy.poison, name, chainStep);
        return;
      case 'damagePerEnemyBurn':
        dealDamage(enemy, v(effect.factor, item) * enemy.burn, name, chainStep);
        return;
      case 'doubleEnemyPoison': {
        const added = Math.min(enemy.poison, v(effect.maxAdded, item));
        enemy.poison += added;
        write(owner.side, 'poison', `${name} verdoppelt das Gift von ${enemy.name}: +${added} → ${enemy.poison} Gift`);
        return;
      }
      case 'hasteNeighbors': {
        const seconds = v(effect.seconds, item);
        const ticks = Math.round((seconds * 1000) / rules.tickMs);
        for (const other of owner.items) {
          if (other.cooldownMs !== null && isNeighbor(item, other)) {
            other.hasteTicks += ticks;
            write(owner.side, 'haste', `${name} gibt ${label(other)} ${de(seconds)} s Hast`);
          }
        }
        return;
      }
      case 'chargeNeighbors': {
        const seconds = v(effect.seconds, item);
        for (const other of owner.items) {
          if (other.cooldownMs !== null && isNeighbor(item, other)) {
            write(owner.side, 'charge', `${name} lädt ${label(other)} um ${de(seconds)} s`);
            chargeItem(owner, other, Math.round(seconds * 1000), chainStep + 1);
          }
        }
        return;
      }
      case 'triggerNeighbors':
        for (const other of owner.items) {
          if (other.cooldownMs !== null && isNeighbor(item, other)) activate(owner, other, chainStep + 1);
        }
        return;
    }
  };

  /** Ein Item löst aus (inkl. Multicast) und reagierende Items werden sofort abgearbeitet. */
  function activate(owner: Fighter, item: RuntimeItem, chainStep: number): void {
    if (chainStep > rules.maxChainSteps) {
      write(owner.side, 'limit', `Kette zu lang: ${label(item)} löst nicht mehr aus`);
      return;
    }
    const casts = 1 + item.multicast;
    for (let cast = 1; cast <= casts; cast++) {
      if (item.activationsThisTick >= rules.maxActivationsPerItemPerTick) {
        if (!item.limitLoggedThisTick) {
          item.limitLoggedThisTick = true;
          write(owner.side, 'limit', `${label(item)} hat das Limit von ${rules.maxActivationsPerItemPerTick} Auslösungen in diesem Tick erreicht`);
        }
        return;
      }
      item.activationsThisTick++;
      write(owner.side, 'activate', `${owner.name}: ${label(item)} löst aus` + (casts > 1 ? ` (${cast}/${casts})` : '') + (chainStep > 0 ? ` [Kette ${chainStep}]` : ''));
      for (const effect of item.def.effects) applyEffect(owner, item, effect, chainStep);

      // Reagierende Items (Krötenamulett, Blasebalg, Aufziehschlüssel)
      for (const listener of owner.items) {
        if (listener === item) continue;
        for (const passive of listener.def.passives) {
          if (passive.type !== 'onActivate') continue;
          const inPlace = passive.source === 'neighbors' ? isNeighbor(listener, item) : isLeftOf(item, listener);
          if (!inPlace) continue;
          if (passive.direction !== undefined && passive.direction !== item.def.direction) continue;
          for (const effect of passive.effects) applyEffect(owner, listener, effect, chainStep);
        }
      }
    }
  }

  // ---------- Statuseffekte und Erschöpfung ----------

  const statusStep = (f: Fighter) => {
    if (f.poison > 0 && timeMs % rules.poisonIntervalMs === 0) {
      f.hp -= f.poison; // Gift ignoriert den Schild
      write(f.side, 'statusTick', `Gift: ${f.name} verliert ${f.poison} HP → HP ${f.hp}`);
      checkLowHp(f, 0);
    }
    if (f.burn > 0 && timeMs % f.burnIntervalMs === 0) {
      dealDamage(f, f.burn, 'Verbrennung', 0);
      f.burn = Math.max(0, f.burn - rules.burnDecay);
      // Lavaherz des Gegners lädt bei jedem Verbrennungs-Tick
      const enemy = enemyOf(f);
      for (const item of enemy.items) {
        for (const passive of item.def.passives) {
          if (passive.type === 'chargeOnEnemyBurnTick') chargeItem(enemy, item, Math.round(v(passive.seconds, item) * 1000), 0);
        }
      }
    }
    if (timeMs >= rules.fatigueStartMs && (timeMs - rules.fatigueStartMs) % rules.fatigueIntervalMs === 0) {
      const amount = (timeMs - rules.fatigueStartMs) / rules.fatigueIntervalMs + 1;
      f.hp -= amount; // ignoriert den Schild
      write(f.side, 'fatigue', `Erschöpfung: ${f.name} verliert ${amount} HP → HP ${f.hp}`);
      checkLowHp(f, 0);
    }
  };

  const chargeStep = (f: Fighter) => {
    for (const item of f.items) {
      if (item.cooldownMs === null) continue;
      const hasted = item.hasteTicks > 0;
      if (hasted) item.hasteTicks--;
      const gain = Math.round((rules.tickMs * item.speedPercent * (hasted ? 2 : 1)) / 100);
      chargeItem(f, item, gain, 0);
    }
  };

  const outcome = (): Side | 'draw' | null => {
    const dead0 = fighters[0].hp <= 0;
    const dead1 = fighters[1].hp <= 0;
    if (dead0 && dead1) return 'draw';
    if (dead0) return 1;
    if (dead1) return 0;
    return null;
  };

  write(null, 'start', `Kampf: ${fighters[0].name} (${fighters[0].maxHp} HP) gegen ${fighters[1].name} (${fighters[1].maxHp} HP)`);

  recordFrame();
  let winner: Side | 'draw' | null = null;
  let tick = 0;
  while (winner === null && timeMs < rules.maxBattleMs) {
    tick++;
    timeMs = tick * rules.tickMs;
    const order: Fighter[] = tick % 2 === 1 ? [fighters[0], fighters[1]] : [fighters[1], fighters[0]];
    for (const f of fighters) {
      for (const item of f.items) {
        item.activationsThisTick = 0;
        item.limitLoggedThisTick = false;
      }
    }
    for (const f of order) statusStep(f);
    for (const f of order) chargeStep(f);
    recordFrame();
    winner = outcome();
  }

  const final: Side | 'draw' = winner ?? 'draw';
  write(null, 'end', final === 'draw' ? 'Unentschieden' : `${fighters[final].name} gewinnt`);

  return { winner: final, durationMs: timeMs, fighters: [snapshot(fighters[0]), snapshot(fighters[1])], log, ...(frames ? { frames } : {}) };
}

/** Kampf-Log als lesbarer Text, z. B. „[ 3,0 s] Spieler: Giftdolch löst aus“. */
export function formatLog(log: readonly LogEntry[]): string {
  return log.map((e) => `[${(e.timeMs / 1000).toFixed(1).replace('.', ',').padStart(5)} s] ${e.text}`).join('\n');
}
