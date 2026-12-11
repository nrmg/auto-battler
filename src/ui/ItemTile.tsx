// Darstellung eines Items als Kachel (Platzhalter-Grafik: Farbe je Richtung, Name, Stufe).
import { levelName } from '../engine/simulate';
import type { Level } from '../engine/types';
import { DIRECTION_NAMES, LEVEL_FACTORS, itemDef } from './itemHelpers';

/** Item-Kachel mit Name, Cooldown, Stufe und optional Aufladungs-Ring */
export function ItemTile({ defId, level, charge, flash, hasted }: { defId: string; level: Level; charge?: number; flash?: boolean; hasted?: boolean }) {
  const def = itemDef(defId);
  const ring = charge === undefined || def.cooldown === null ? undefined : `conic-gradient(var(--ring) ${Math.round(charge * 360)}deg, transparent 0)`;
  return (
    <div className={`tile ${def.direction} lvl${level}${flash ? ' flash' : ''}${hasted ? ' hasted' : ''}`}>
      {ring && <div className="ring" style={{ background: ring }} />}
      <span className="tile-name">{def.name}</span>
      <span className="tile-meta">
        {def.cooldown === null ? 'passiv' : `${String(def.cooldown).replace('.', ',')} s`}
        {level > 1 && <b> · {levelName(level)}</b>}
      </span>
    </div>
  );
}

/** Ausführliche Beschreibung für die Info-Leiste (Tooltip). */
export function ItemInfo({ defId, level }: { defId: string; level: Level }) {
  const def = itemDef(defId);
  return (
    <div className="info">
      <strong>{def.name}</strong> <span className="muted">({DIRECTION_NAMES[def.direction]}, {levelName(level)}, {def.cooldown === null ? 'passiv' : `Cooldown ${String(def.cooldown).replace('.', ',')} s`})</span>
      <div>{def.description}</div>
      {level > 1 && <div className="muted">Angaben gelten für Bronze. Zahlenwerte auf {levelName(level)}: {LEVEL_FACTORS[level - 1]}, außer wo im Text eigene Werte je Stufe stehen.</div>}
    </div>
  );
}
