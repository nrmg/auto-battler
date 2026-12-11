// Kampfansicht: spielt den fertig berechneten Kampf Tick für Tick ab (HP-Balken, Cooldown-Ringe, Kampf-Log).
import { useEffect, useRef, useState } from 'react';
import { COMBAT_RULES } from '../data/rules';
import { formatLog } from '../engine/simulate';
import type { Build, Frame } from '../engine/types';
import type { FightOutcome } from '../game/run';
import { GRID_SIZE, isSlotOpen, slotCoords } from '../game/rules';
import { ItemTile } from './ItemTile';

const SPEEDS = [1, 2, 4] as const;

function FighterPanel({ build, frame, side }: { build: Build; frame: Frame['fighters'][number]; side: 'left' | 'right' }) {
  const hpShare = Math.max(0, frame.hp) / frame.maxHp;
  return (
    <div className={`fighter-panel ${side}`}>
      <h2>{build.name}</h2>
      <div className="hpbar" aria-label={`HP ${frame.hp} von ${frame.maxHp}`}>
        <div className="hpfill" style={{ width: `${hpShare * 100}%` }} />
        <span>
          {frame.hp} / {frame.maxHp} HP
        </span>
      </div>
      <div className="status">
        {frame.shield > 0 && <span className="chip shield">Schild {frame.shield}</span>}
        {frame.poison > 0 && <span className="chip poison">Gift {frame.poison}</span>}
        {frame.burn > 0 && <span className="chip burn">Verbrennung {frame.burn}</span>}
      </div>
      <div className="grid small" style={{ gridTemplateColumns: `repeat(${COMBAT_RULES.gridColumns}, var(--cell-s))` }}>
        {Array.from({ length: GRID_SIZE }, (_, index) => {
          const [x, y] = slotCoords(index);
          const placed = build.items.find((i) => i.x === x && i.y === y);
          const itemFrame = frame.items.find((i) => i.x === x && i.y === y);
          return (
            <div key={index} className={`slot${isSlotOpen(index, build.round) ? '' : ' locked'}`}>
              {placed && itemFrame && (
                <ItemTile defId={placed.defId} level={placed.level} charge={itemFrame.charge} flash={itemFrame.activations > 0} hasted={itemFrame.hasted} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function BattleView({ outcome, onContinue }: { outcome: FightOutcome; onContinue: () => void }) {
  const frames = outcome.battle.frames!;
  const [index, setIndex] = useState(0);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const done = index >= frames.length - 1;
  const last = useRef<number | null>(null);
  const carry = useRef(0);

  useEffect(() => {
    if (done) return;
    let raf = 0;
    const step = (now: number) => {
      if (last.current !== null) {
        carry.current += (now - last.current) * speed;
        const advance = Math.floor(carry.current / COMBAT_RULES.tickMs);
        if (advance > 0) {
          carry.current -= advance * COMBAT_RULES.tickMs;
          setIndex((i) => Math.min(frames.length - 1, i + advance));
        }
      }
      last.current = now;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      last.current = null;
    };
  }, [done, speed, frames.length]);

  const frame = frames[index];
  const visibleLog = outcome.battle.log.filter((e) => e.timeMs <= frame.timeMs);
  const shownLog = done ? visibleLog : visibleLog.slice(-14);
  const { winner } = outcome.battle;
  const resultText = winner === 'draw' ? 'Unentschieden – kein Leben verloren' : winner === 0 ? 'Sieg!' : 'Niederlage – ein Leben verloren';

  return (
    <section className="panel battle">
      <div className="row-head">
        <h2>
          Kampf – {(frame.timeMs / 1000).toFixed(1).replace('.', ',')} s
        </h2>
        <div className="controls">
          {SPEEDS.map((s) => (
            <button key={s} className={`secondary${s === speed ? ' active' : ''}`} onClick={() => setSpeed(s)} disabled={done}>
              {s}×
            </button>
          ))}
          <button className="secondary" onClick={() => setIndex(frames.length - 1)} disabled={done}>
            Überspringen
          </button>
        </div>
      </div>
      <div className="arena">
        <FighterPanel build={outcome.player} frame={frame.fighters[0]} side="left" />
        <FighterPanel build={outcome.opponent} frame={frame.fighters[1]} side="right" />
      </div>
      {done && (
        <div className={`result ${winner === 0 ? 'win' : winner === 1 ? 'loss' : 'draw'}`}>
          <span>{resultText}</span>
          <button className="fight" onClick={onContinue}>
            Weiter
          </button>
        </div>
      )}
      <h3>Kampf-Log</h3>
      <pre className="log">{formatLog(shownLog)}</pre>
    </section>
  );
}
