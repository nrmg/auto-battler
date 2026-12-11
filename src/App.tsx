// Vorläufige Seite: zeigt einen Kampf zwischen zwei Beispiel-Builds mit Kampf-Log.
// Shop, Drag & Drop und Run-Ablauf kommen im nächsten Schritt (spielbarer Prototyp).
import { useMemo, useState } from 'react';
import { DEFAULT_CONFIG } from './data/config';
import { DEMO_BUILDS } from './data/demoBuilds';
import { COMBAT_RULES } from './data/rules';
import { formatLog, levelName, simulate } from './engine/simulate';
import type { Build } from './engine/types';

function Grid({ build }: { build: Build }) {
  const cells = [];
  for (let y = 0; y < COMBAT_RULES.gridRows; y++) {
    for (let x = 0; x < COMBAT_RULES.gridColumns; x++) {
      const placed = build.items.find((i) => i.x === x && i.y === y);
      const def = placed ? DEFAULT_CONFIG.items.get(placed.defId) : undefined;
      cells.push(
        <div key={`${x},${y}`} className={def ? `cell item ${def.direction}` : 'cell'} title={def ? `${def.name}: ${def.description}` : undefined}>
          {def && placed ? `${def.name}${placed.level > 1 ? ` (${levelName(placed.level)})` : ''}` : ''}
        </div>,
      );
    }
  }
  return <div className="grid">{cells}</div>;
}

function Picker({ value, onChange }: { value: number; onChange: (i: number) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
      {DEMO_BUILDS.map((b, i) => (
        <option key={b.name} value={i}>
          {b.name}
        </option>
      ))}
    </select>
  );
}

export default function App() {
  const [a, setA] = useState(0);
  const [b, setB] = useState(1);
  const [ran, setRan] = useState(false);
  const result = useMemo(() => (ran ? simulate(DEMO_BUILDS[a], DEMO_BUILDS[b], DEFAULT_CONFIG) : null), [a, b, ran]);

  return (
    <>
      <h1>Auto Battler – Kampf-Engine (Testansicht)</h1>
      <p className="hint">Vorläufige Ansicht zum Prüfen der Kampf-Simulation. Shop, Drag &amp; Drop und Runs folgen im nächsten Schritt.</p>
      <div className="fighters">
        {[
          { value: a, set: setA },
          { value: b, set: setB },
        ].map((side, i) => (
          <div className="fighter" key={i}>
            <Picker value={side.value} onChange={(v) => { side.set(v); setRan(false); }} />
            <Grid build={DEMO_BUILDS[side.value]} />
          </div>
        ))}
      </div>
      <button onClick={() => setRan(true)}>Kampf starten</button>
      {result && (
        <>
          <p className="result">
            {result.winner === 'draw' ? 'Unentschieden' : `${result.fighters[result.winner].name} gewinnt`} nach {(result.durationMs / 1000).toFixed(1).replace('.', ',')} s
          </p>
          <pre className="log">{formatLog(result.log)}</pre>
        </>
      )}
    </>
  );
}
