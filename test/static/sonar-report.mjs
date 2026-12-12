// Descarga de SonarCloud el quality gate, los issues y los security hotspots y los relaciona
// con los casos de prueba. Uso (desde test/): node static/sonar-report.mjs
// Variables: SONAR_TOKEN, SONAR_PROJECT_KEY, SONAR_ORGANIZATION y SONAR_PULL_REQUEST o SONAR_BRANCH.
import fs from 'node:fs';
import path from 'node:path';
import { saveChecks } from '../helpers/checks.mjs';
import { checksFor } from './rules.mjs';

const { SONAR_TOKEN, SONAR_PROJECT_KEY, SONAR_ORGANIZATION, SONAR_PULL_REQUEST, SONAR_BRANCH } = process.env;
const HOST = 'https://sonarcloud.io';
const dir = path.resolve('reports', 'static');
fs.mkdirSync(dir, { recursive: true });

// El escaner solo escribe este archivo si subio el analisis: sin el, la API devolveria datos antiguos
if (!fs.existsSync(path.resolve('..', '.scannerwork', 'report-task.txt'))) {
  fs.writeFileSync(path.join(dir, 'sonar.md'), '## SonarCloud\n\nEl análisis no se completó: revisar el log del job.\n');
  console.error('No hay análisis nuevo de SonarCloud');
  process.exit(1);
}

const scope = SONAR_PULL_REQUEST ? { pullRequest: SONAR_PULL_REQUEST } : { branch: SONAR_BRANCH };

async function get(endpoint, params) {
  const url = new URL(endpoint, HOST);
  for (const [key, value] of Object.entries(params)) if (value) url.searchParams.set(key, value);
  const res = await fetch(url, { headers: { Authorization: `Bearer ${SONAR_TOKEN}` }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`SonarCloud ${endpoint}: HTTP ${res.status}`);
  return res.json();
}

async function getAll(endpoint, params, key) {
  const items = [];
  // La API entrega como maximo 10 000 resultados (20 paginas de 500)
  for (let page = 1; page <= 20; page++) {
    const body = await get(endpoint, { ...params, ps: 500, p: page });
    items.push(...body[key]);
    if (items.length >= body.paging.total) break;
  }
  return items;
}

const gate = (await get('/api/qualitygates/project_status', { projectKey: SONAR_PROJECT_KEY, ...scope })).projectStatus;
const issues = await getAll('/api/issues/search', { componentKeys: SONAR_PROJECT_KEY, organization: SONAR_ORGANIZATION, resolved: 'false', ...scope }, 'issues');
const hotspots = await getAll('/api/hotspots/search', { projectKey: SONAR_PROJECT_KEY, status: 'TO_REVIEW', ...scope }, 'hotspots');

const location = (x) => `${x.component.replace(`${SONAR_PROJECT_KEY}:`, '')}:${x.line ?? 0}`;
const findings = [
  ...issues.map((i) => ({ rule: i.rule, location: location(i), type: i.type, severity: i.severity, message: i.message })),
  ...hotspots.map((h) => ({ rule: h.ruleKey, location: location(h), type: 'SECURITY_HOTSPOT', severity: h.vulnerabilityProbability, message: h.message })),
];

fs.writeFileSync(path.join(dir, 'sonar.json'), JSON.stringify({ qualityGate: gate, findings }, null, 2));

const cell = (text) => String(text).replaceAll('|', '\\|');
let md = `## SonarCloud\n\n**Quality gate:** ${gate.status}\n\n| Condición | Estado | Valor | Umbral |\n|---|---|---|---|\n`;
for (const c of gate.conditions ?? []) md += `| ${c.metricKey} | ${c.status} | ${c.actualValue ?? ''} | ${c.errorThreshold ?? ''} |\n`;
md += `\n**Hallazgos abiertos:** ${issues.length} issues y ${hotspots.length} security hotspots.\n\n| Tipo | Severidad | Regla | Ubicación | Mensaje |\n|---|---|---|---|---|\n`;
for (const f of findings) md += `| ${f.type} | ${f.severity} | ${f.rule} | ${cell(f.location)} | ${cell(f.message)} |\n`;
fs.writeFileSync(path.join(dir, 'sonar.md'), md);
console.log(`Quality gate ${gate.status}: ${issues.length} issues, ${hotspots.length} hotspots`);

saveChecks('static-sonar', checksFor('sonar', 'SonarCloud', findings));
if (gate.status === 'ERROR') process.exitCode = 1;
