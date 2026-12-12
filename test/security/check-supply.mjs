// Evalua los reportes de dependencias y contenedores (reports/supply/*.json), escribe un resumen
// en reports/supply/<herramienta>.md y falla si hay vulnerabilidades altas o criticas en el producto.
// Uso (desde test/): node security/check-supply.mjs <npm-audit|snyk|trivy>
import fs from 'node:fs';
import path from 'node:path';
import { saveChecks } from '../helpers/checks.mjs';

const tool = process.argv[2];
const dir = path.resolve('reports', 'supply');
const LEVELS = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
const BLOCKING = new Set(['CRITICAL', 'HIGH']);
const problems = [];

const read = (name) => {
  const file = path.join(dir, name);
  if (!fs.existsSync(file)) throw new Error(`no existe ${name}`);
  return JSON.parse(fs.readFileSync(file, 'utf8'));
};
const severityOf = (s) => (String(s).toUpperCase() === 'MODERATE' ? 'MEDIUM' : String(s).toUpperCase());
const cell = (text) => String(text ?? '').replaceAll('|', '\\|').replaceAll('\n', ' ');

/** Tabla de conteos por objetivo y detalle de los hallazgos altos y criticos. */
function report(title, targets) {
  let md = `## ${title}\n\n| Objetivo | Críticas | Altas | Medias | Bajas | ¿Bloquea? |\n|---|---|---|---|---|---|\n`;
  const detail = [];
  for (const { target, findings, gate } of targets) {
    const count = LEVELS.map((level) => findings.filter((f) => f.severity === level).length);
    md += `| ${cell(target)} | ${count.join(' | ')} | ${gate ? 'sí' : 'solo informa'} |\n`;
    const high = findings.filter((f) => BLOCKING.has(f.severity));
    detail.push(...high.map((f) => ({ target, ...f })));
    if (gate && high.length) problems.push(`${target}: ${high.length} altas o críticas`);
  }
  if (detail.length) {
    detail.sort((a, b) => LEVELS.indexOf(a.severity) - LEVELS.indexOf(b.severity));
    md += '\n| Severidad | Objetivo | Componente | Hallazgo | Corrección |\n|---|---|---|---|---|\n';
    for (const f of detail.slice(0, 40)) md += `| ${f.severity} | ${cell(f.target)} | ${cell(f.component)} | ${cell(f.id)} | ${cell(f.fix)} |\n`;
    if (detail.length > 40) md += `\n_${detail.length - 40} hallazgos más en los JSON del artefacto._\n`;
  }
  return md;
}

function npmAudit() {
  const toTarget = (name, label, gate) => {
    const json = read(name);
    if (json.error) throw new Error(`${name}: ${json.error.summary ?? json.error.code}`);
    const findings = Object.values(json.vulnerabilities).map((v) => ({
      severity: severityOf(v.severity),
      component: `${v.name} ${v.range}`,
      id: v.via.map((x) => (typeof x === 'string' ? x : x.title)).join('; '),
      fix: v.fixAvailable ? 'disponible' : 'sin corrección',
    }));
    return { target: label, findings, gate };
  };
  return report('npm audit', [
    toTarget('npm-audit-BACKEND-prod.json', 'BACKEND (producción)', true),
    toTarget('npm-audit-FRONTEND-prod.json', 'FRONTEND (producción)', true),
    toTarget('npm-audit-BACKEND.json', 'BACKEND (con desarrollo)', false),
    toTarget('npm-audit-FRONTEND.json', 'FRONTEND (con desarrollo)', false),
    toTarget('npm-audit-test.json', 'test (herramientas de prueba)', false),
    toTarget('npm-audit-root.json', 'raíz', false),
  ]);
}

function snyk() {
  const projects = [read('snyk.json')].flat();
  const targets = projects.map((p) => {
    const label = p.displayTargetFile ?? p.targetFile ?? p.projectName ?? 'proyecto';
    if (p.error || !p.vulnerabilities) throw new Error(`Snyk no analizó ${label}: ${p.error ?? 'sin resultados'}`);
    // Snyk repite cada vulnerabilidad por cada ruta de dependencia
    const unique = new Map(p.vulnerabilities.map((v) => [`${v.id}|${v.packageName}@${v.version}`, v]));
    const findings = [...unique.values()].map((v) => ({
      severity: severityOf(v.severity),
      component: `${v.packageName}@${v.version}`,
      id: `${v.id} ${v.title}`,
      fix: v.fixedIn?.length ? v.fixedIn.join(', ') : 'sin corrección',
    }));
    return { target: label, findings, gate: true };
  });
  return report('Snyk Open Source (dependencias de producción)', targets);
}

function trivy() {
  const scans = { 'trivy-fs.json': 'repositorio', 'trivy-image-backend.json': 'imagen backend', 'trivy-image-frontend.json': 'imagen frontend', 'trivy-image-postgres.json': 'imagen PostgreSQL' };
  const targets = [];
  const secrets = [];
  for (const [file, label] of Object.entries(scans)) {
    const findings = [];
    for (const result of read(file).Results ?? []) {
      for (const v of result.Vulnerabilities ?? []) {
        findings.push({ severity: v.Severity, component: `${v.PkgName} ${v.InstalledVersion}`, id: v.VulnerabilityID, fix: v.FixedVersion || 'sin corrección' });
      }
      for (const m of result.Misconfigurations ?? []) {
        findings.push({ severity: m.Severity, component: result.Target, id: `${m.ID} ${m.Title}`, fix: 'configuración' });
      }
      for (const s of result.Secrets ?? []) {
        findings.push({ severity: s.Severity, component: `${result.Target}:${s.StartLine}`, id: s.RuleID, fix: 'retirar y rotar' });
        secrets.push(`${result.Target}:${s.StartLine}`);
      }
    }
    targets.push({ target: label, findings, gate: true });
  }
  saveChecks('trivy-secrets', [
    {
      cp: 'CP-12',
      title: 'sin secretos en el repositorio ni en las imágenes (Trivy)',
      passed: secrets.length === 0,
      detail: secrets.length ? `${secrets.length} en ${[...new Set(secrets)].slice(0, 5).join(', ')}` : 'sin hallazgos',
    },
  ]);
  return report('Trivy (repositorio, configuración e imágenes)', targets);
}

const TOOLS = { 'npm-audit': npmAudit, snyk, trivy };
if (!TOOLS[tool]) {
  console.error('Uso: node security/check-supply.mjs <npm-audit|snyk|trivy>');
  process.exit(2);
}

fs.mkdirSync(dir, { recursive: true });
let md;
try {
  md = TOOLS[tool]();
} catch (error) {
  md = `## ${tool}\n\nNo se pudo evaluar: ${error.message}\n`;
  problems.push(error.message);
}
md += problems.length ? `\n**Falla:** ${problems.join('; ')}.\n` : '\n**Sin vulnerabilidades altas ni críticas que bloqueen.**\n';
fs.writeFileSync(path.join(dir, `${tool}.md`), md);
console.log(md);
if (problems.length) process.exitCode = 1;
