// Falla si los reportes de ZAP contienen alertas de riesgo alto.
// Uso: node security/check-zap.mjs
import fs from 'node:fs';
import path from 'node:path';
import { saveChecks } from '../helpers/checks.mjs';

const HIGH = 3;
// Reglas de ZAP: XSS (40012, 40014, 40016, 40017, 40026), SQLi (40018-40022, 40024, 40027),
// inyeccion de codigo y comandos (90019, 90020). Recorrido de rutas e inclusion de archivos (6, 7).
const INJECTION = new Set([40012, 40014, 40016, 40017, 40018, 40019, 40020, 40021, 40022, 40024, 40026, 40027, 90019, 90020]);
const PATHS = new Set([6, 7]);

const checks = [];
const check = (cp, title, alerts) =>
  checks.push({
    cp,
    title,
    passed: alerts.length === 0,
    detail: alerts.length ? alerts.map((a) => `${a.alert}, riesgo/confianza ${a.riskdesc} (x${a.count})`).join('; ') : 'sin alertas',
  });

for (const scan of ['api', 'frontend']) {
  const file = path.resolve('reports', 'zap', `${scan}.json`);
  if (!fs.existsSync(file)) {
    checks.push({ cp: 'CP-11', title: `ZAP ${scan}: genera el reporte`, passed: false, detail: `no existe ${scan}.json` });
    continue;
  }
  const report = JSON.parse(fs.readFileSync(file, 'utf8'));
  const high = (report.site || []).flatMap((s) => s.alerts || []).filter((a) => Number(a.riskcode) >= HIGH);
  check('CP-11', `ZAP ${scan}: sin inyección ni XSS de riesgo alto`, high.filter((a) => INJECTION.has(Number(a.pluginid))));
  if (scan === 'api') check('CP-07', 'ZAP api: sin recorrido de rutas ni inclusión de archivos', high.filter((a) => PATHS.has(Number(a.pluginid))));
  check('CP-11', `ZAP ${scan}: sin otras alertas de riesgo alto`, high.filter((a) => !INJECTION.has(Number(a.pluginid)) && !PATHS.has(Number(a.pluginid))));
}

saveChecks('zap', checks);
