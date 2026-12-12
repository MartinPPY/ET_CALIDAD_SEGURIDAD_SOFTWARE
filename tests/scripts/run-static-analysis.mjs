import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import js from '@eslint/js';
import globals from 'globals';
import pluginSecurity from 'eslint-plugin-security';
import pluginReactHooks from 'eslint-plugin-react-hooks';
import pluginJsxA11y from 'eslint-plugin-jsx-a11y';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TESTS_DIR = path.resolve(__dirname, '..');
const ROOT_DIR = path.resolve(TESTS_DIR, '..');
const BACKEND_DIR = path.resolve(ROOT_DIR, 'BACKEND');
const FRONTEND_DIR = path.resolve(ROOT_DIR, 'FRONTEND');
const REPORTS_DIR = path.resolve(TESTS_DIR, 'reports');
const OUTPUT_PATH = path.resolve(REPORTS_DIR, 'static-analysis.json');

function collectSourceFiles(dirPath, extensions) {
  const results = [];
  if (!fs.existsSync(dirPath)) return results;

  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(fullPath, extensions));
    } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
      results.push(fullPath);
    }
  }
  return results;
}

function toRelPath(absPath) {
  return path.relative(ROOT_DIR, absPath).replace(/\\/g, '/');
}

async function runEslintAudit() {
  const securityRules = pluginSecurity.configs?.recommended?.rules || {};
  const jsxA11yRules =
    pluginJsxA11y.flatConfigs?.recommended?.rules ||
    pluginJsxA11y.configs?.recommended?.rules ||
    {};

  const backendEslint = new ESLint({
    cwd: BACKEND_DIR,
    overrideConfigFile: true,
    overrideConfig: [
      js.configs.recommended,
      {
        files: ['**/*.js'],
        linterOptions: { reportUnusedDisableDirectives: 'off' },
        languageOptions: {
          ecmaVersion: 'latest',
          sourceType: 'module',
          globals: { ...globals.node, ...globals.es2021 },
        },
        plugins: {
          security: pluginSecurity,
        },
        rules: {
          ...securityRules,
          'no-unused-vars': 'warn',
        },
      },
    ],
  });

  const frontendEslint = new ESLint({
    cwd: FRONTEND_DIR,
    overrideConfigFile: true,
    overrideConfig: [
      js.configs.recommended,
      {
        files: ['**/*.{js,jsx}'],
        linterOptions: { reportUnusedDisableDirectives: 'off' },
        languageOptions: {
          ecmaVersion: 'latest',
          sourceType: 'module',
          parserOptions: { ecmaFeatures: { jsx: true } },
          globals: { ...globals.browser, ...globals.es2021 },
        },
        plugins: {
          'react-hooks': pluginReactHooks,
          'jsx-a11y': pluginJsxA11y,
        },
        rules: {
          ...jsxA11yRules,
          'react-hooks/rules-of-hooks': 'error',
          'react-hooks/exhaustive-deps': 'warn',
          'no-unused-vars': ['warn', { varsIgnorePattern: '^[A-Z_]' }],
        },
      },
    ],
  });

  const [backendRaw, frontendRaw] = await Promise.all([
    backendEslint.lintFiles(['src/**/*.js']),
    frontendEslint.lintFiles(['src/**/*.{js,jsx}']),
  ]);

  const summarizeResults = (target, rawList) => {
    let errorCount = 0;
    let warningCount = 0;
    const messages = [];

    for (const item of rawList) {
      errorCount += item.errorCount;
      warningCount += item.warningCount;
      const relFile = toRelPath(item.filePath);
      for (const msg of item.messages) {
        messages.push({
          target,
          file: relFile,
          line: msg.line || 1,
          column: msg.column || 1,
          location: `${relFile}:${msg.line || 1}`,
          severity: msg.severity === 2 ? 'error' : 'warning',
          ruleId: msg.ruleId || 'syntax',
          message: msg.message,
        });
      }
    }

    return {
      filesScanned: rawList.length,
      errorCount,
      warningCount,
      messages,
    };
  };

  return {
    backend: summarizeResults('BACKEND', backendRaw),
    frontend: summarizeResults('FRONTEND', frontendRaw),
  };
}

function runSastPatternScan() {
  const backendFiles = collectSourceFiles(path.join(BACKEND_DIR, 'src'), ['.js']);
  const frontendFiles = collectSourceFiles(path.join(FRONTEND_DIR, 'src'), ['.js', '.jsx']);
  const allFiles = [...backendFiles, ...frontendFiles];

  const findings = [];
  const addFinding = (finding) => {
    findings.push({
      id: `SAST-${String(findings.length + 1).padStart(2, '0')}`,
      ...finding,
      location: `${finding.file}:${finding.line}`,
    });
  };

  for (const absFile of allFiles) {
    const relFile = toRelPath(absFile);
    const content = fs.readFileSync(absFile, 'utf8');
    const lines = content.split(/\r?\n/);

    lines.forEach((lineText, idx) => {
      const lineNo = idx + 1;
      const trimmed = lineText.trim();
      if (trimmed.startsWith('//')) return;

      if (/['"`]alone15['"`]/.test(lineText)) {
        addFinding({
          ruleId: 'ATLAS-SAST-HARDCODED-DB-PASSWORD',
          severity: 'CRITICAL',
          owasp: 'A07:2021 - Identification and Authentication Failures (CWE-798)',
          title: 'Credencial de base de datos PostgreSQL codificada en duro (alone15)',
          file: relFile,
          line: lineNo,
          snippet: trimmed,
        });
      }

      if (/JWT_SECRET\s*\|\|\s*['"`]inseguro['"`]/.test(lineText)) {
        addFinding({
          ruleId: 'ATLAS-SAST-WEAK-JWT-SECRET',
          severity: 'CRITICAL',
          owasp: 'A02:2021 - Cryptographic Failures (CWE-798)',
          title: 'Secreto JWT débil de respaldo ("inseguro") permite falsificación de tokens',
          file: relFile,
          line: lineNo,
          snippet: trimmed,
        });
      }

      if (/\bdelay\s*\(\s*4000\s*\)/.test(lineText)) {
        addFinding({
          ruleId: 'ATLAS-SAST-ARTIFICIAL-DELAY',
          severity: 'HIGH',
          owasp: 'ISO/IEC 25010 - Eficiencia de Desempeño / Disponibilidad',
          title: 'Retardo artificial bloqueante delay(4000) incumple SLA (< 1000 ms)',
          file: relFile,
          line: lineNo,
          snippet: trimmed,
        });
      }

      if (/multer\.memoryStorage\s*\(\s*\)/.test(lineText)) {
        const hasLimits = /\blimits\s*:/.test(content);
        const hasFileFilter = /\bfileFilter\s*:/.test(content);
        if (!hasLimits || !hasFileFilter) {
          addFinding({
            ruleId: 'ATLAS-SAST-UNRESTRICTED-UPLOAD',
            severity: 'HIGH',
            owasp: 'A04:2021 - Insecure Design (CWE-400 / CWE-434)',
            title: 'Carga de archivos en RAM (multer.memoryStorage) sin límites de tamaño ni filtro MIME',
            file: relFile,
            line: lineNo,
            snippet: trimmed,
          });
        }
      }

      if (/app\.use\s*\(\s*cors\s*\(\s*\)\s*\)/.test(lineText)) {
        addFinding({
          ruleId: 'ATLAS-SAST-WILDCARD-CORS',
          severity: 'MEDIUM',
          owasp: 'A05:2021 - Security Misconfiguration (CWE-942)',
          title: 'Política CORS abierta sin restricción de orígenes permitidos',
          file: relFile,
          line: lineNo,
          snippet: trimmed,
        });
      }

      if (/glosa\s*:\s*(?:err|error|e)\.message\b/.test(lineText)) {
        addFinding({
          ruleId: 'ATLAS-SAST-RAW-ERROR-LEAK',
          severity: 'MEDIUM',
          owasp: 'A05:2021 - Security Misconfiguration (CWE-209)',
          title: 'Exposición de mensajes de excepción internos (err.message) hacia el cliente HTTP',
          file: relFile,
          line: lineNo,
          snippet: trimmed,
        });
      }

      if (
        relFile.includes('AuthContext.jsx') &&
        (/localStorage\.getItem\s*\(\s*['"`]role['"`]\s*\)\s*\|\|\s*['"`]administrador['"`]/.test(
          lineText
        ) ||
          /localStorage\.setItem\s*\(\s*['"`]token['"`]/.test(lineText))
      ) {
        addFinding({
          ruleId: 'ATLAS-SAST-CLIENT-SESSION-PRIVILEGE',
          severity: 'HIGH',
          owasp: 'A01:2021 - Broken Access Control / A07:2021 (CWE-269 / CWE-922)',
          title: 'Persistencia insegura de JWT en localStorage / escalamiento a rol "administrador" por defecto',
          file: relFile,
          line: lineNo,
          snippet: trimmed,
        });
      }

      if (/#fffff(?![0-9a-fA-F])/i.test(lineText)) {
        addFinding({
          ruleId: 'ATLAS-SAST-INVALID-CSS-HEX',
          severity: 'LOW',
          owasp: 'ISO/IEC 25010 - Mantenibilidad / Accesibilidad Visual',
          title: 'Color hexadecimal inválido de 5 dígitos (#fffff) en paleta de tema MUI',
          file: relFile,
          line: lineNo,
          snippet: trimmed,
        });
      }
    });
  }

  const bySeverity = {
    CRITICAL: findings.filter((f) => f.severity === 'CRITICAL').length,
    HIGH: findings.filter((f) => f.severity === 'HIGH').length,
    MEDIUM: findings.filter((f) => f.severity === 'MEDIUM').length,
    LOW: findings.filter((f) => f.severity === 'LOW').length,
  };

  const byRule = findings.reduce((acc, item) => {
    acc[item.ruleId] = (acc[item.ruleId] || 0) + 1;
    return acc;
  }, {});

  return {
    filesScanned: allFiles.length,
    totalFindings: findings.length,
    bySeverity,
    byRule,
    findings,
  };
}

function runReadOnlyNpmAudit(targetDir, label) {
  const npmCliCandidate = path.join(
    path.dirname(process.execPath),
    'node_modules',
    'npm',
    'bin',
    'npm-cli.js'
  );

  let rawOutput = '';
  try {
    if (fs.existsSync(npmCliCandidate)) {
      rawOutput = execFileSync(
        process.execPath,
        [npmCliCandidate, 'audit', '--package-lock-only', '--json'],
        { cwd: targetDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
      );
    } else {
      rawOutput = execFileSync(
        process.platform === 'win32' ? 'npm.cmd' : 'npm',
        ['audit', '--package-lock-only', '--json'],
        {
          cwd: targetDir,
          encoding: 'utf8',
          shell: process.platform === 'win32',
          stdio: ['ignore', 'pipe', 'pipe'],
        }
      );
    }
  } catch (err) {
    rawOutput = err.stdout ? String(err.stdout) : '';
  }

  let parsed = {};
  try {
    parsed = rawOutput ? JSON.parse(rawOutput) : {};
  } catch {
    parsed = {};
  }

  const vulnsMeta = parsed?.metadata?.vulnerabilities || {};
  const counts = {
    critical: Number(vulnsMeta.critical || 0),
    high: Number(vulnsMeta.high || 0),
    moderate: Number(vulnsMeta.moderate || 0),
    low: Number(vulnsMeta.low || 0),
    info: Number(vulnsMeta.info || 0),
    total: Number(
      vulnsMeta.total ??
        Number(vulnsMeta.critical || 0) +
          Number(vulnsMeta.high || 0) +
          Number(vulnsMeta.moderate || 0) +
          Number(vulnsMeta.low || 0)
    ),
  };

  const packages = Object.entries(parsed?.vulnerabilities || {}).map(([pkgName, details]) => ({
    name: pkgName,
    severity: details.severity || 'unknown',
    range: details.range || '*',
    fixAvailable: Boolean(details.fixAvailable),
  }));

  return {
    target: label,
    mode: 'read-only (--package-lock-only)',
    counts,
    packages,
    error: parsed?.error?.summary || null,
  };
}

async function main() {
  fs.mkdirSync(REPORTS_DIR, { recursive: true });

  const eslintReport = await runEslintAudit();
  const sastReport = runSastPatternScan();
  const dependencyAudit = {
    backend: runReadOnlyNpmAudit(BACKEND_DIR, 'BACKEND'),
    frontend: runReadOnlyNpmAudit(FRONTEND_DIR, 'FRONTEND'),
  };

  const combinedReport = {
    generatedAt: new Date().toISOString(),
    system: 'Sistema de Gestión Atlas',
    mode: 'strictly-read-only',
    eslint: eslintReport,
    sast: sastReport,
    dependencies: dependencyAudit,
  };

  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(combinedReport, null, 2), 'utf8');

  console.log('================================================================');
  console.log(' AUDITORÍA ESTÁTICA, SAST Y SCA (READ-ONLY) - SISTEMA ATLAS');
  console.log('================================================================');
  console.log(
    `[ESLint BACKEND]  Archivos: ${eslintReport.backend.filesScanned} | Errores: ${eslintReport.backend.errorCount} | Warnings: ${eslintReport.backend.warningCount}`
  );
  console.log(
    `[ESLint FRONTEND] Archivos: ${eslintReport.frontend.filesScanned} | Errores: ${eslintReport.frontend.errorCount} | Warnings: ${eslintReport.frontend.warningCount}`
  );
  console.log(
    `[SAST Patterns]   Hallazgos Totales: ${sastReport.totalFindings} (CRITICAL: ${sastReport.bySeverity.CRITICAL}, HIGH: ${sastReport.bySeverity.HIGH}, MEDIUM: ${sastReport.bySeverity.MEDIUM}, LOW: ${sastReport.bySeverity.LOW})`
  );
  console.log(
    `[SCA npm audit]   BACKEND Vulns: ${dependencyAudit.backend.counts.total} (C:${dependencyAudit.backend.counts.critical} H:${dependencyAudit.backend.counts.high} M:${dependencyAudit.backend.counts.moderate} L:${dependencyAudit.backend.counts.low})`
  );
  console.log(
    `[SCA npm audit]   FRONTEND Vulns: ${dependencyAudit.frontend.counts.total} (C:${dependencyAudit.frontend.counts.critical} H:${dependencyAudit.frontend.counts.high} M:${dependencyAudit.frontend.counts.moderate} L:${dependencyAudit.frontend.counts.low})`
  );
  console.log(`Reporte JSON generado en: ${OUTPUT_PATH}`);
  console.log('================================================================');
}

main().catch((err) => {
  console.error('Error ejecutando análisis estático:', err);
  process.exitCode = 1;
});
