// Evalua los umbrales de CP-14 y deja el resultado en reports/checks/.
// Uso: node load/check-thresholds.mjs <normal|peak|stress|lighthouse>
import fs from 'node:fs';
import path from 'node:path';
import { API_URL, WEB_URL } from '../helpers/api.js';
import { saveChecks } from '../helpers/checks.mjs';

const scenario = process.argv[2];
const dir = path.resolve('reports', 'load', scenario || '');
const checks = [];
const check = (title, passed, detail) => checks.push({ cp: 'CP-14', title, passed, detail });

const P95_MS = 300;
const ERROR_PCT = 1;
const LCP_MS = 2000;

async function alive(url) {
  for (let i = 0; i < 20; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (res.ok) return true;
    } catch {
      // reintento
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
  return false;
}

async function checkAlive() {
  const [apiOk, webOk] = await Promise.all([alive(`${API_URL}/`), alive(`${WEB_URL}/`)]);
  check(`${scenario}: API y frontend disponibles al terminar`, apiOk && webOk, `API ${apiOk ? 'ok' : 'caída'}, frontend ${webOk ? 'ok' : 'caído'}`);
}

const percentile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];

/** Divide una linea CSV respetando campos entre comillas. */
function splitCsv(line) {
  const out = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (quoted && line[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === ',' && !quoted) {
      out.push(field);
      field = '';
    } else field += c;
  }
  out.push(field);
  return out;
}

/** Tramos de 30 s del JTL: usuarios activos, errores y p95. */
function timeline(jtl) {
  const [head, ...lines] = fs.readFileSync(jtl, 'utf8').split('\n').filter(Boolean);
  const cols = splitCsv(head.trim());
  const at = Object.fromEntries(cols.map((c, i) => [c, i]));
  const rows = lines.map((l) => splitCsv(l.trim()));
  const start = rows.reduce((min, r) => Math.min(min, Number(r[at.timeStamp])), Infinity);
  const buckets = [];
  for (const r of rows) {
    const i = Math.floor((Number(r[at.timeStamp]) - start) / 30000);
    buckets[i] ??= { second: i * 30, users: 0, errors: 0, times: [] };
    const b = buckets[i];
    b.users = Math.max(b.users, Number(r[at.allThreads]));
    if (r[at.success] !== 'true') b.errors++;
    b.times.push(Number(r[at.elapsed]));
  }
  return buckets.filter(Boolean).map((b) => {
    b.times.sort((x, y) => x - y);
    return { second: b.second, users: b.users, samples: b.times.length, errorPct: (100 * b.errors) / b.times.length, p95: percentile(b.times, 95) };
  });
}

async function checkJMeter() {
  const statsFile = path.join(dir, 'html', 'statistics.json');
  if (!fs.existsSync(statsFile)) {
    check(`${scenario}: JMeter genera el reporte`, false, 'no existe statistics.json');
    return;
  }
  const stats = JSON.parse(fs.readFileSync(statsFile, 'utf8'));
  const total = stats.Total;
  const labels = Object.keys(stats).filter((k) => k !== 'Total').sort();

  let md = `## Carga ${scenario}\n\n| Petición | Muestras | Errores % | p50 ms | p95 ms | p99 ms |\n|---|---|---|---|---|---|\n`;
  for (const label of [...labels, 'Total']) {
    const s = stats[label];
    md += `| ${label} | ${s.sampleCount} | ${s.errorPct.toFixed(2)} | ${Math.round(s.pct1ResTime)} | ${Math.round(s.pct2ResTime)} | ${Math.round(s.pct3ResTime)} |\n`;
  }

  if (scenario === 'normal') {
    for (const label of labels) {
      const p95 = Math.round(stats[label].pct2ResTime);
      check(`normal: p95 de ${label} < ${P95_MS} ms`, p95 < P95_MS, `p95 = ${p95} ms`);
    }
    check(`normal: errores < ${ERROR_PCT} %`, total.errorPct < ERROR_PCT, `${total.errorPct.toFixed(2)} %`);
  } else if (scenario === 'peak') {
    check(`peak: errores < ${ERROR_PCT} % con 200 usuarios`, total.errorPct < ERROR_PCT, `${total.errorPct.toFixed(2)} %`);
    await checkAlive();
  } else {
    const buckets = timeline(path.join(dir, 'results.jtl'));
    const breaking = buckets.find((b) => b.errorPct > ERROR_PCT);
    md += '\n| Segundo | Usuarios | Muestras | Errores % | p95 ms |\n|---|---|---|---|---|\n';
    for (const b of buckets) md += `| ${b.second} | ${b.users} | ${b.samples} | ${b.errorPct.toFixed(2)} | ${b.p95} |\n`;
    md += breaking
      ? `\n**Punto de quiebre:** errores > ${ERROR_PCT} % con ~${breaking.users} usuarios.\n`
      : `\n**Sin punto de quiebre:** errores ≤ ${ERROR_PCT} % hasta ${Math.max(0, ...buckets.map((b) => b.users))} usuarios.\n`;
    await checkAlive();
  }
  fs.writeFileSync(path.join(dir, 'resumen.md'), md);
  console.log(md);
}

function checkPage(folder, name, route) {
  const manifestFile = path.resolve('reports', folder, 'manifest.json');
  if (!fs.existsSync(manifestFile)) {
    check(`${name}: Lighthouse genera el reporte`, false, 'no existe manifest.json');
    return;
  }
  const runs = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  for (const run of runs.filter((r) => r.isRepresentativeRun)) {
    const report = JSON.parse(fs.readFileSync(path.resolve('reports', folder, path.basename(run.jsonPath)), 'utf8'));
    const url = report.finalDisplayedUrl || report.finalUrl;
    const lcp = Math.round(report.audits['largest-contentful-paint'].numericValue);
    const measured = new URL(url).pathname === route;
    check(`${name} en 4G móvil: LCP < ${LCP_MS} ms`, measured && lcp < LCP_MS, measured ? `LCP = ${lcp} ms` : `se midió ${url}, no ${route}`);
  }
}

function checkLighthouse() {
  checkPage('lighthouse', 'Inicio de sesión', '/login');
  checkPage('lighthouse-panel', 'Panel principal', '/home');
}

if (!['normal', 'peak', 'stress', 'lighthouse'].includes(scenario)) {
  console.error('Uso: node load/check-thresholds.mjs <normal|peak|stress|lighthouse>');
  process.exit(2);
}
if (scenario === 'lighthouse') checkLighthouse();
else await checkJMeter();

saveChecks(`load-${scenario}`, checks);
