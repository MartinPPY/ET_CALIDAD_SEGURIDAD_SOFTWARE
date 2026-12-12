// Resume los reportes JSON de ESLint, los relaciona con los casos de prueba y falla si hay errores.
// Uso (desde test/): node static/check-eslint.mjs
import fs from 'node:fs';
import path from 'node:path';
import { saveChecks } from '../helpers/checks.mjs';
import { checksFor } from './rules.mjs';

const dir = path.resolve('reports', 'static');
const root = path.resolve('..');
const findings = [];
let errors = 0;
let warnings = 0;
let md = '## ESLint\n\n| Configuración | Errores | Advertencias |\n|---|---|---|\n';

for (const [name, label] of [['frontend', 'Propia del frontend'], ['extended', 'Ampliada (seguridad y accesibilidad)']]) {
  const file = path.join(dir, `eslint-${name}.json`);
  if (!fs.existsSync(file)) {
    console.error(`No existe ${file}: ESLint no generó el reporte`);
    process.exit(1);
  }
  const results = JSON.parse(fs.readFileSync(file, 'utf8'));
  const count = (key) => results.reduce((total, r) => total + r[key], 0);
  errors += count('errorCount');
  warnings += count('warningCount');
  md += `| ${label} | ${count('errorCount')} | ${count('warningCount')} |\n`;
  for (const r of results) {
    const relative = path.relative(root, r.filePath).replaceAll('\\', '/');
    for (const m of r.messages) findings.push({ rule: m.ruleId || 'parser', location: `${relative}:${m.line}` });
  }
}

const byRule = new Map();
for (const f of findings) byRule.set(f.rule, (byRule.get(f.rule) ?? 0) + 1);
md += '\n| Regla | Hallazgos |\n|---|---|\n';
for (const [rule, total] of [...byRule].sort((a, b) => b[1] - a[1])) md += `| ${rule} | ${total} |\n`;
fs.writeFileSync(path.join(dir, 'eslint.md'), md);
console.log(md);

saveChecks('static-eslint', checksFor('eslint', 'ESLint', findings));
if (errors) {
  console.error(`ESLint: ${errors} errores y ${warnings} advertencias`);
  process.exitCode = 1;
}
