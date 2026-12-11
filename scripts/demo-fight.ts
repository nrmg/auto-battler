// Startet einen Beispielkampf in der Konsole: npm run sim -- [Build A] [Build B]
// Ohne Angaben kämpfen die ersten beiden Beispiel-Builds.
import { DEFAULT_CONFIG } from '../src/data/config';
import { DEMO_BUILDS } from '../src/data/demoBuilds';
import { formatLog, simulate } from '../src/engine/simulate';

const pick = (index: string | undefined, fallback: number) => DEMO_BUILDS[index === undefined ? fallback : Number(index)] ?? DEMO_BUILDS[fallback];
const a = pick(process.argv[2], 0);
const b = pick(process.argv[3], 1);
const result = simulate(a, b, DEFAULT_CONFIG);
console.log(formatLog(result.log));
console.log(`\nErgebnis: ${result.winner === 'draw' ? 'Unentschieden' : result.fighters[result.winner].name + ' gewinnt'} nach ${(result.durationMs / 1000).toFixed(1).replace('.', ',')} s`);
