import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TESTS_DIR = path.resolve(__dirname, '..');
const REPORTS_DIR = path.resolve(TESTS_DIR, 'reports');
const VITEST_JSON_PATH = path.resolve(REPORTS_DIR, 'vitest-results.json');
const STATIC_JSON_PATH = path.resolve(REPORTS_DIR, 'static-analysis.json');
const HTML_OUTPUT_PATH = path.resolve(REPORTS_DIR, 'atlas-qa-dashboard.html');

function stripAnsi(text = '') {
  return String(text).replace(/\u001b\[[0-9;]*m/g, '');
}

function escapeHtml(text = '') {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function readJsonIfExists(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function formatFailureSnippet(failureMessages = []) {
  if (!failureMessages || failureMessages.length === 0) return '';
  const cleaned = stripAnsi(failureMessages.join('\n')).trim();
  const lines = cleaned
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.length > 0)
    .slice(0, 6);
  return lines.join('\n');
}

function normalizeSuiteName(rawPath = '') {
  const normalized = rawPath.replace(/\\/g, '/');
  const marker = '/tests/';
  const idx = normalized.lastIndexOf(marker);
  return idx !== -1 ? normalized.slice(idx + marker.length) : path.basename(normalized);
}

function classifySuiteCategory(relSuite) {
  if (relSuite.startsWith('unit/')) return 'Pruebas Unitarias';
  if (relSuite.startsWith('integration/')) return 'Pruebas de Integración';
  if (relSuite.startsWith('security/')) return 'Seguridad Dinámica (OWASP Top 10)';
  if (relSuite.startsWith('nonfunctional/')) return 'No Funcionales (SLA & Accesibilidad)';
  return 'Suite Automatizada';
}

function buildHtmlDashboard(vitestData, staticData) {
  const suites = Array.isArray(vitestData.testResults) ? vitestData.testResults : [];
  const totalTests = Number(vitestData.numTotalTests || 0);
  const passedTests = Number(vitestData.numPassedTests || 0);
  const failedTests = Number(vitestData.numFailedTests || 0);

  const sast = staticData.sast || {
    totalFindings: 0,
    bySeverity: { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 },
    findings: [],
  };
  const eslintBackend = staticData.eslint?.backend || {
    filesScanned: 0,
    errorCount: 0,
    warningCount: 0,
    messages: [],
  };
  const eslintFrontend = staticData.eslint?.frontend || {
    filesScanned: 0,
    errorCount: 0,
    warningCount: 0,
    messages: [],
  };
  const depBackend = staticData.dependencies?.backend?.counts || {
    critical: 0,
    high: 0,
    moderate: 0,
    low: 0,
    total: 0,
  };
  const depFrontend = staticData.dependencies?.frontend?.counts || {
    critical: 0,
    high: 0,
    moderate: 0,
    low: 0,
    total: 0,
  };

  const totalDepVulns = depBackend.total + depFrontend.total;
  const totalEslintIssues =
    eslintBackend.errorCount +
    eslintBackend.warningCount +
    eslintFrontend.errorCount +
    eslintFrontend.warningCount;

  const suiteBlocksHtml = suites
    .map((suite) => {
      const relSuite = normalizeSuiteName(suite.name);
      const category = classifySuiteCategory(relSuite);
      const assertions = Array.isArray(suite.assertionResults) ? suite.assertionResults : [];
      const suitePassed = assertions.filter((a) => a.status === 'passed').length;
      const suiteFailed = assertions.filter((a) => a.status === 'failed').length;
      const suiteDuration = Math.max(
        0,
        Math.round((suite.endTime || 0) - (suite.startTime || 0))
      );

      const rowsHtml = assertions
        .map((assertion) => {
          const isPass = assertion.status === 'passed';
          const isFail = assertion.status === 'failed';
          const durationMs =
            assertion.duration != null ? `${Math.round(assertion.duration)} ms` : '< 1 ms';
          const badgeHtml = isPass
            ? '<span class="badge badge-pass">PASS</span>'
            : isFail
              ? '<span class="badge badge-fail">FAIL (Hallazgo Detectado)</span>'
              : `<span class="badge badge-neutral">${escapeHtml(assertion.status)}</span>`;

          const snippet = isFail ? formatFailureSnippet(assertion.failureMessages) : '';
          const evidenceHtml = snippet
            ? `<pre class="evidence-pre">${escapeHtml(snippet)}</pre>`
            : '<span class="muted">Control verificado conforme al criterio normativo.</span>';

          const idMatch = (assertion.title || '').match(/^(CP-[A-Z0-9-]+)\s*:\s*(.*)$/);
          const caseId = idMatch ? idMatch[1] : 'CP-AUTO';
          const caseDesc = idMatch ? idMatch[2] : assertion.title || '';

          return `
            <tr class="${isFail ? 'row-finding' : ''}">
              <td class="col-id"><code>${escapeHtml(caseId)}</code></td>
              <td class="col-title">${escapeHtml(caseDesc)}</td>
              <td class="col-status">${badgeHtml}</td>
              <td class="col-time">${escapeHtml(durationMs)}</td>
              <td class="col-evidence">${evidenceHtml}</td>
            </tr>`;
        })
        .join('');

      return `
        <section class="card suite-card">
          <div class="suite-header">
            <div>
              <span class="category-pill">${escapeHtml(category)}</span>
              <h3>${escapeHtml(relSuite)}</h3>
            </div>
            <div class="suite-meta">
              <span class="meta-pass">PASS: ${suitePassed}</span>
              <span class="meta-fail">Hallazgos: ${suiteFailed}</span>
              <span class="meta-time">${suiteDuration} ms</span>
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID Caso</th>
                  <th>Caso de Prueba / Requisito Normativo</th>
                  <th>Estado</th>
                  <th>Duración</th>
                  <th>Evidencia Técnica</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml || '<tr><td colspan="5" class="muted">Sin casos registrados en esta suite.</td></tr>'}
              </tbody>
            </table>
          </div>
        </section>`;
    })
    .join('');

  const sastRowsHtml = (sast.findings || [])
    .map(
      (f) => `
      <tr>
        <td><code>${escapeHtml(f.id)}</code></td>
        <td><span class="sev sev-${escapeHtml((f.severity || 'LOW').toLowerCase())}">${escapeHtml(f.severity)}</span></td>
        <td>${escapeHtml(f.owasp)}</td>
        <td><code>${escapeHtml(f.location)}</code></td>
        <td>
          <strong>${escapeHtml(f.title)}</strong>
          <pre class="evidence-pre">${escapeHtml(f.snippet)}</pre>
        </td>
      </tr>`
    )
    .join('');

  const eslintSample = [
    ...(eslintBackend.messages || []),
    ...(eslintFrontend.messages || []),
  ].slice(0, 15);

  const eslintRowsHtml = eslintSample
    .map(
      (m) => `
      <tr>
        <td><span class="category-pill">${escapeHtml(m.target)}</span></td>
        <td><code>${escapeHtml(m.location)}</code></td>
        <td><code>${escapeHtml(m.ruleId)}</code></td>
        <td><span class="sev sev-${m.severity === 'error' ? 'high' : 'medium'}">${escapeHtml(m.severity.toUpperCase())}</span></td>
        <td>${escapeHtml(m.message)}</td>
      </tr>`
    )
    .join('');

  const generatedTimestamp = new Date().toLocaleString('es-CL', {
    dateStyle: 'full',
    timeStyle: 'medium',
  });

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Evidencia QA &amp; AppSec - Sistema de Gestión Atlas</title>
  <style>
    :root {
      --bg: #f8fafc;
      --surface: #ffffff;
      --border: #e2e8f0;
      --text: #0f172a;
      --muted: #475569;
      --primary: #0f766e;
      --pass-bg: #dcfce7;
      --pass-fg: #166534;
      --fail-bg: #fee2e2;
      --fail-fg: #991b1b;
      --warn-bg: #fef3c7;
      --warn-fg: #92400e;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 28px;
      font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.45;
    }
    .container { max-width: 1320px; margin: 0 auto; }
    header.hero {
      background: var(--surface);
      border: 1px solid var(--border);
      border-left: 6px solid var(--primary);
      border-radius: 10px;
      padding: 20px 24px;
      margin-bottom: 20px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      flex-wrap: wrap;
    }
    header.hero h1 { margin: 0 0 6px; font-size: 1.5rem; color: var(--text); }
    header.hero p { margin: 0; color: var(--muted); font-size: 0.92rem; }
    .meta-box { text-align: right; font-size: 0.85rem; color: var(--muted); }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 14px;
      margin-bottom: 22px;
    }
    .kpi-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 16px 18px;
    }
    .kpi-label { font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); font-weight: 600; }
    .kpi-value { font-size: 1.95rem; font-weight: 800; margin: 6px 0 4px; }
    .kpi-sub { font-size: 0.82rem; color: var(--muted); }
    .val-pass { color: var(--pass-fg); }
    .val-fail { color: var(--fail-fg); }
    .val-warn { color: var(--warn-fg); }
    .section-title { font-size: 1.2rem; margin: 26px 0 12px; color: var(--text); border-bottom: 2px solid var(--border); padding-bottom: 6px; }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 18px;
      margin-bottom: 16px;
    }
    .suite-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
      margin-bottom: 12px;
    }
    .suite-header h3 { margin: 4px 0 0; font-size: 1.02rem; }
    .suite-meta { display: flex; gap: 10px; font-size: 0.84rem; font-weight: 600; }
    .meta-pass { color: var(--pass-fg); }
    .meta-fail { color: var(--fail-fg); }
    .meta-time { color: var(--muted); }
    .category-pill {
      display: inline-block;
      background: #ccfbf1;
      color: #115e59;
      font-size: 0.74rem;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 999px;
    }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 0.86rem; }
    th, td { text-align: left; padding: 9px 10px; border-bottom: 1px solid var(--border); vertical-align: top; }
    th { background: #f1f5f9; font-weight: 700; color: #334155; white-space: nowrap; }
    tr.row-finding { background: #fffafb; }
    .col-id { width: 130px; white-space: nowrap; }
    .col-status { width: 195px; white-space: nowrap; }
    .col-time { width: 90px; white-space: nowrap; text-align: right; }
    .col-evidence { min-width: 310px; max-width: 480px; }
    .badge {
      display: inline-block;
      padding: 3px 9px;
      border-radius: 999px;
      font-weight: 700;
      font-size: 0.76rem;
    }
    .badge-pass { background: var(--pass-bg); color: var(--pass-fg); }
    .badge-fail { background: var(--fail-bg); color: var(--fail-fg); }
    .badge-neutral { background: #e2e8f0; color: #334155; }
    .sev {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 0.74rem;
      font-weight: 700;
    }
    .sev-critical { background: #7f1d1d; color: #ffffff; }
    .sev-high { background: var(--fail-bg); color: var(--fail-fg); }
    .sev-medium { background: var(--warn-bg); color: var(--warn-fg); }
    .sev-low { background: #e0f2fe; color: #075985; }
    .evidence-pre {
      margin: 4px 0 0;
      padding: 7px 9px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      font-family: Consolas, "Courier New", monospace;
      font-size: 0.76rem;
      white-space: pre-wrap;
      word-break: break-word;
      color: #1e293b;
    }
    code {
      font-family: Consolas, "Courier New", monospace;
      background: #f1f5f9;
      padding: 2px 5px;
      border-radius: 4px;
      font-size: 0.81rem;
    }
    .muted { color: var(--muted); font-size: 0.82rem; }
    .grid-two {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(380px, 1fr));
      gap: 16px;
    }
    @media print {
      body { background: #ffffff; padding: 8px; }
      .card, .kpi-card, header.hero { break-inside: avoid; box-shadow: none; }
    }
  </style>
</head>
<body>
  <div class="container">
    <header class="hero">
      <div>
        <h1>Panel de Evidencia QA, Seguridad y Análisis Estático — Sistema de Gestión Atlas</h1>
        <p>Evaluación Transversal (ISO/IEC 25010, OWASP Top 10:2021, WCAG 2.1 AA) — Ejecución Automatizada Aislada en <code>tests/</code></p>
      </div>
      <div class="meta-box">
        <div><strong>Generado:</strong> ${escapeHtml(generatedTimestamp)}</div>
        <div><strong>Modo Código Fuente:</strong> Read-Only (0 modificaciones en BACKEND/FRONTEND)</div>
      </div>
    </header>

    <section class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Total Pruebas Dinámicas</div>
        <div class="kpi-value">${totalTests}</div>
        <div class="kpi-sub">${suites.length} suites ejecutadas en Vitest 3</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Controles Conformes (PASS)</div>
        <div class="kpi-value val-pass">${passedTests}</div>
        <div class="kpi-sub">Requisitos funcionales y de seguridad cumplidos</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Defectos / Vulnerabilidades (FAIL)</div>
        <div class="kpi-value val-fail">${failedTests}</div>
        <div class="kpi-sub">Hallazgos reales reproducidos normativamente</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Hallazgos SAST + ESLint</div>
        <div class="kpi-value val-warn">${sast.totalFindings} SAST / ${totalEslintIssues} Lint</div>
        <div class="kpi-sub">Críticos SAST: ${sast.bySeverity?.CRITICAL || 0} | Altos: ${sast.bySeverity?.HIGH || 0}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Vulnerabilidades SCA (npm audit)</div>
        <div class="kpi-value val-fail">${totalDepVulns}</div>
        <div class="kpi-sub">Backend: ${depBackend.total} | Frontend: ${depFrontend.total}</div>
      </div>
    </section>

    <h2 class="section-title">1. Resultados de Ejecución Dinámica por Suite (Vitest 3)</h2>
    ${suiteBlocksHtml || '<div class="card"><p class="muted">No se encontró vitest-results.json. Ejecute npm test primero.</p></div>'}

    <h2 class="section-title">2. Auditoría de Dependencias SCA (npm audit --package-lock-only) y Resumen ESLint</h2>
    <div class="grid-two">
      <div class="card">
        <h3>Vulnerabilidades en Dependencias (SCA)</h3>
        <table>
          <thead>
            <tr>
              <th>Componente</th>
              <th>Critical</th>
              <th>High</th>
              <th>Moderate</th>
              <th>Low</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>BACKEND</strong></td>
              <td>${depBackend.critical}</td>
              <td>${depBackend.high}</td>
              <td>${depBackend.moderate}</td>
              <td>${depBackend.low}</td>
              <td><strong>${depBackend.total}</strong></td>
            </tr>
            <tr>
              <td><strong>FRONTEND</strong></td>
              <td>${depFrontend.critical}</td>
              <td>${depFrontend.high}</td>
              <td>${depFrontend.moderate}</td>
              <td>${depFrontend.low}</td>
              <td><strong>${depFrontend.total}</strong></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="card">
        <h3>Resumen Análisis Estático ESLint 9</h3>
        <table>
          <thead>
            <tr>
              <th>Componente</th>
              <th>Archivos</th>
              <th>Errores</th>
              <th>Warnings</th>
              <th>Plugins Aplicados</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>BACKEND</strong></td>
              <td>${eslintBackend.filesScanned}</td>
              <td>${eslintBackend.errorCount}</td>
              <td>${eslintBackend.warningCount}</td>
              <td><code>@eslint/js</code>, <code>security</code></td>
            </tr>
            <tr>
              <td><strong>FRONTEND</strong></td>
              <td>${eslintFrontend.filesScanned}</td>
              <td>${eslintFrontend.errorCount}</td>
              <td>${eslintFrontend.warningCount}</td>
              <td><code>@eslint/js</code>, <code>react-hooks</code>, <code>jsx-a11y</code></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <h2 class="section-title">3. Hallazgos SAST en Código Fuente (${sast.totalFindings} detectados)</h2>
    <section class="card">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Severidad</th>
              <th>Categoría OWASP / Norma</th>
              <th>Archivo:Línea</th>
              <th>Descripción y Fragmento</th>
            </tr>
          </thead>
          <tbody>
            ${sastRowsHtml || '<tr><td colspan="5" class="muted">Sin hallazgos SAST.</td></tr>'}
          </tbody>
        </table>
      </div>
    </section>

    <h2 class="section-title">4. Muestra de Alertas ESLint (Calidad, Hooks y Accesibilidad JSX)</h2>
    <section class="card">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Módulo</th>
              <th>Ubicación</th>
              <th>Regla</th>
              <th>Nivel</th>
              <th>Mensaje</th>
            </tr>
          </thead>
          <tbody>
            ${eslintRowsHtml || '<tr><td colspan="5" class="muted">Sin alertas ESLint registradas.</td></tr>'}
          </tbody>
        </table>
      </div>
    </section>
  </div>
</body>
</html>`;
}

function main() {
  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  const vitestData = readJsonIfExists(VITEST_JSON_PATH, {
    numTotalTests: 0,
    numPassedTests: 0,
    numFailedTests: 0,
    testResults: [],
  });
  const staticData = readJsonIfExists(STATIC_JSON_PATH, {});

  const html = buildHtmlDashboard(vitestData, staticData);
  fs.writeFileSync(HTML_OUTPUT_PATH, html, 'utf8');
  console.log(`Dashboard HTML QA generado exitosamente en: ${HTML_OUTPUT_PATH}`);
}

main();
