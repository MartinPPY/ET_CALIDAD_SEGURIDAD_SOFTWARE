// Resumen CP-01..CP-18 a partir de los reportes JSON de Vitest, Cypress (mochawesome) y las
// verificaciones de carga, seguridad y analisis estatico (reports/checks/*.json; static-* es estatico).
// Uso: node scripts/summary.mjs   → imprime Markdown, escribe reports/resumen.md y $GITHUB_STEP_SUMMARY.
import fs from 'node:fs';
import path from 'node:path';

const reports = path.resolve('reports');
const LEVELS = { unit: 'Unitarias', integration: 'Integración', cypress: 'E2E (Cypress)', checks: 'Otras verificaciones', static: 'Estático' };
const cps = Array.from({ length: 18 }, (_, i) => `CP-${String(i + 1).padStart(2, '0')}`);
const CP_ID = /CP-(0[1-9]|1[0-8])/g;
const table = Object.fromEntries(cps.map((cp) => [cp, Object.fromEntries(Object.keys(LEVELS).map((l) => [l, { pass: 0, fail: 0 }]))]));
const failures = [];
const pending = [];

const idsOf = (title, full) => {
  const own = title.match(CP_ID);
  return [...new Set(own || full.match(CP_ID) || [])];
};
const record = (level, title, full, passed) => {
  for (const cp of idsOf(title, full)) {
    table[cp][level][passed ? 'pass' : 'fail']++;
    if (!passed) failures.push(`- **${cp}** (${LEVELS[level]}): ${title}`);
  }
};

for (const level of ['unit', 'integration']) {
  const file = path.join(reports, `${level}-results.json`);
  if (!fs.existsSync(file)) continue;
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const suite of json.testResults || []) {
    for (const t of suite.assertionResults || []) {
      if (t.status === 'pending' || t.status === 'skipped') continue;
      record(level, t.title, t.fullName || t.title, t.status === 'passed');
    }
  }
}

const walk = (node, fn) => {
  if (Array.isArray(node)) return node.forEach((n) => walk(n, fn));
  if (node && typeof node === 'object') {
    if (node.fullTitle && node.state) fn(node);
    Object.values(node).forEach((v) => walk(v, fn));
  }
};
const cyDir = path.join(reports, 'cypress');
if (fs.existsSync(cyDir)) {
  for (const f of fs.readdirSync(cyDir).filter((x) => x.endsWith('.json'))) {
    walk(JSON.parse(fs.readFileSync(path.join(cyDir, f), 'utf8')), (t) => {
      if (t.state === 'pending') return;
      record('cypress', t.title, t.fullTitle, t.state === 'passed');
    });
  }
}

const checksDir = path.join(reports, 'checks');
if (fs.existsSync(checksDir)) {
  for (const f of fs.readdirSync(checksDir).filter((x) => x.endsWith('.json'))) {
    for (const c of JSON.parse(fs.readFileSync(path.join(checksDir, f), 'utf8'))) {
      if (c.pending) {
        pending.push({ cp: c.cp, text: `${c.title} (${c.detail})` });
        continue;
      }
      record(f.startsWith('static-') ? 'static' : 'checks', `${c.title} (${c.detail})`, c.cp, c.passed);
    }
  }
}

const cell = ({ pass, fail }) => (pass + fail === 0 ? '—' : `${fail ? '❌' : '✅'} ${pass}/${pass + fail}`);
const total = (cp) => Object.values(table[cp]).reduce((a, v) => ({ pass: a.pass + v.pass, fail: a.fail + v.fail }), { pass: 0, fail: 0 });
let md = '## Resultados por caso de prueba\n\n| Caso | Unitarias | Integración | E2E (Cypress) | Otras verificaciones | Estático | Estado |\n|---|---|---|---|---|---|---|\n';
for (const cp of cps) {
  const t = total(cp);
  // El analisis estatico por si solo no demuestra que el caso se cumpla
  const onlyStatic = t.pass === table[cp].static.pass && !t.fail;
  const waiting = pending.some((p) => p.cp === cp);
  let estado = '✅ Cumple';
  if (t.fail) estado = `❌ ${t.fail} fallan`;
  else if (t.pass === 0) estado = waiting ? '🟡 Pendiente' : 'Sin ejecutar';
  else if (onlyStatic) estado = '🟡 Parcial (solo estático)';
  else if (waiting) estado = '🟡 Parcial (falta una parte manual)';
  md += `| ${cp} | ${cell(table[cp].unit)} | ${cell(table[cp].integration)} | ${cell(table[cp].cypress)} | ${cell(table[cp].checks)} | ${cell(table[cp].static)} | ${estado} |\n`;
}
md += '\n_Cada celda: pruebas aprobadas / ejecutadas. Las fallas corresponden a diferencias entre el comportamiento esperado del caso y el sistema bajo prueba._\n';
for (const scenario of ['normal', 'peak', 'stress']) {
  const file = path.join(reports, 'load', scenario, 'resumen.md');
  if (fs.existsSync(file)) md += `\n<details><summary>Carga ${scenario}: percentiles</summary>\n\n${fs.readFileSync(file, 'utf8')}\n</details>\n`;
}
if (pending.length) md += `\n**Pendiente de una acción humana:**\n\n${pending.map((p) => `- ${p.cp}: ${p.text}`).join('\n')}\n`;
const backup = path.join(reports, 'backup', 'resumen.md');
if (fs.existsSync(backup)) md += `\n<details><summary>CP-17 y CP-18: respaldos (pg_dump y pg_restore)</summary>\n\n${fs.readFileSync(backup, 'utf8')}\n</details>\n`;
for (const [tool, label] of [['eslint', 'ESLint'], ['sonar', 'SonarCloud']]) {
  const file = path.join(reports, 'static', `${tool}.md`);
  if (fs.existsSync(file)) md += `\n<details><summary>${label}: detalle</summary>\n\n${fs.readFileSync(file, 'utf8')}\n</details>\n`;
}
// Dependencias y contenedores no corresponden a un caso de prueba: se informan aparte
const supply = [['npm-audit', 'npm audit'], ['snyk', 'Snyk'], ['trivy', 'Trivy']].filter(([tool]) => fs.existsSync(path.join(reports, 'supply', `${tool}.md`)));
if (supply.length) md += '\n### Dependencias y contenedores\n';
for (const [tool, label] of supply) {
  const text = fs.readFileSync(path.join(reports, 'supply', `${tool}.md`), 'utf8');
  const verdict = text.includes('**Falla:**') ? '❌' : '✅';
  md += `\n<details><summary>${verdict} ${label}</summary>\n\n${text}\n</details>\n`;
}
if (fs.existsSync(path.join(reports, 'load'))) md += '\n_JMeter y la aplicación comparten el runner: las latencias son indicativas, no de producción._\n';
if (failures.length) md += `\n<details><summary>Pruebas fallidas (${failures.length})</summary>\n\n${failures.join('\n')}\n\n</details>\n`;

fs.mkdirSync(reports, { recursive: true });
fs.writeFileSync(path.join(reports, 'resumen.md'), md);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
console.log(md);
