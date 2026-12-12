// Formato comun de las verificaciones que no son Vitest/Cypress: [{cp, title, passed, detail, pending?}].
// pending: requiere una accion humana u operacion real; no cuenta como aprobada ni como fallida.
import fs from 'node:fs';
import path from 'node:path';

/** Guarda reports/checks/<name>.json, lo imprime y marca el proceso como fallido si algo no cumple. */
export function saveChecks(name, checks) {
  const dir = path.resolve('reports', 'checks');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(checks, null, 2));
  for (const c of checks) console.log(`${c.pending ? 'PEND ' : c.passed ? 'OK   ' : 'FALLA'} ${c.cp} ${c.title} (${c.detail})`);
  if (!checks.length || checks.some((c) => !c.passed && !c.pending)) process.exitCode = 1;
}
