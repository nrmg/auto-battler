// Hauptseite: verbindet Spiel-Logik (src/game) und Oberfläche (src/ui).
import { useCallback, useEffect, useState } from 'react';
import { PERKS, RUN_RULES } from './data/economy';
import { choosePerk, fight, GameError, newRun, type FightOutcome, type RunState } from './game/run';
import { GRID_SIZE } from './game/rules';
import { BattleView } from './ui/BattleView';
import { ShopView } from './ui/ShopView';

const SAVE_KEY = 'auto-battler-run-v1';

function loadRun(): RunState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as RunState;
    const ok = typeof s.round === 'number' && Array.isArray(s.grid) && s.grid.length === GRID_SIZE && Array.isArray(s.storage) && Array.isArray(s.shop);
    return ok ? s : null;
  } catch {
    return null;
  }
}

function saveRun(state: RunState) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // Speichern ist nur ein Komfort; ohne Speicher läuft das Spiel trotzdem
  }
}

const newSeed = () => (Date.now() ^ Math.floor(Math.random() * 2 ** 31)) | 0;

export default function App() {
  const [state, setState] = useState<RunState>(() => loadRun() ?? newRun(newSeed()));
  const [battle, setBattle] = useState<FightOutcome | null>(null);
  /** Während der Kampf läuft, zeigt die Kopfzeile noch den Stand vor dem Kampf (sonst wäre das Ergebnis verraten). */
  const [before, setBefore] = useState<RunState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmRestart, setConfirmRestart] = useState(false);

  useEffect(() => saveRun(state), [state]);
  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 3500);
    return () => clearTimeout(t);
  }, [error]);

  const act = useCallback((action: (s: RunState) => RunState) => {
    setState((s) => {
      try {
        return action(s);
      } catch (e) {
        if (e instanceof GameError) {
          setError(e.message);
          return s;
        }
        throw e;
      }
    });
  }, []);

  const startFight = () => {
    try {
      const outcome = fight(state);
      setBefore(state);
      setBattle(outcome);
      setState(outcome.state);
    } catch (e) {
      if (e instanceof GameError) setError(e.message);
      else throw e;
    }
  };

  const restart = () => {
    setConfirmRestart(false);
    setBattle(null);
    setBefore(null);
    setState(newRun(newSeed()));
  };

  const shown = battle && before ? before : state;

  return (
    <>
      <header className="topbar">
        <h1>Alchemisten-Turm</h1>
        <div className="stats">
          <span title="Runde">Runde {shown.round}</span>
          <span title="Leben">♥ {shown.lives}</span>
          <span title="Siege">Siege {shown.wins}/{RUN_RULES.winsForVictory}</span>
          <span className="gold" title="Gold">{shown.gold} Gold</span>
        </div>
        {confirmRestart ? (
          <span className="confirm">
            Run wirklich abbrechen?{' '}
            <button className="secondary" onClick={restart}>
              Ja
            </button>{' '}
            <button className="secondary" onClick={() => setConfirmRestart(false)}>
              Nein
            </button>
          </span>
        ) : (
          <button className="secondary" onClick={() => setConfirmRestart(true)}>
            Neuer Run
          </button>
        )}
      </header>

      {error && <div className="toast" role="alert">{error}</div>}

      {battle ? (
        <BattleView key={battle.battle.log.length + ':' + state.history.length} outcome={battle} onContinue={() => { setBattle(null); setBefore(null); }} />
      ) : state.phase === 'won' || state.phase === 'lost' ? (
        <section className="panel end">
          <h2>{state.phase === 'won' ? 'Run gewonnen!' : 'Run verloren'}</h2>
          <p>
            {state.wins} Siege, {state.history.filter((h) => h.result === 'loss').length} Niederlagen, {state.history.filter((h) => h.result === 'draw').length} Unentschieden in {state.history.length} Runden.
          </p>
          <button className="fight" onClick={restart}>
            Neuer Run
          </button>
        </section>
      ) : state.phase === 'perk' ? (
        <section className="panel">
          <h2>Wähle einen Perk</h2>
          <div className="perk-choices">
            {state.perkChoices.map((id) => {
              const perk = PERKS.find((p) => p.id === id)!;
              return (
                <button key={id} className="perk-card" onClick={() => act((s) => choosePerk(s, id))}>
                  <b>{perk.name}</b>
                  <span>{perk.description}</span>
                </button>
              );
            })}
          </div>
        </section>
      ) : (
        <ShopView state={state} act={act} onFight={startFight} />
      )}

      {state.history.length > 0 && !battle && (
        <footer className="history muted small">
          Verlauf:{' '}
          {state.history.map((h) => `R${h.round} ${h.result === 'win' ? 'Sieg' : h.result === 'loss' ? 'Niederlage' : 'Unentschieden'} gegen ${h.opponent}`).join(' · ')}
        </footer>
      )}
    </>
  );
}
