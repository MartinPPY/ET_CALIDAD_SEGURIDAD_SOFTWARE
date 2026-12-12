// CP-12: contrasenas con bcrypt, datos y documentos cifrados en reposo y repositorio sin secretos.
// Requiere los contenedores arriba y reports/security/gitleaks.json.
// Uso: node security/check-at-rest.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { FILES, STRONG_PASSWORD, createAdminSession, createCliente, createContrato } from '../helpers/api.js';
import { saveChecks } from '../helpers/checks.mjs';

const psql = (sql) =>
  execFileSync(
    'docker',
    ['exec', 'atlas-postgres', 'psql', '-U', process.env.POSTGRES_USER || 'postgres', '-d', process.env.POSTGRES_DB || 'atlas', '-tAc', sql],
    { encoding: 'utf8' },
  ).trim();

const checks = [];
const check = (title, passed, detail) => checks.push({ cp: 'CP-12', title, passed, detail });

const CUENTA = '000123456789';
const admin = await createAdminSession('cp12');
const cliente = await createCliente(admin.token, { numero_cuenta: CUENTA });
const contrato = await createContrato(admin.token, cliente.body.id, {}, FILES.pdf);
if (cliente.status !== 201 || contrato.status !== 201) throw new Error('No se pudieron crear los datos de CP-12');

// Los nombres e ids vienen de datos generados por esta misma prueba. No se imprimen valores almacenados.
const hash = psql(`SELECT contrasena_hash FROM usuarios WHERE nombre_usuario = '${admin.nombre_usuario}'`);
const esBcrypt = /^\$2[aby]\$\d{2}\$.{53}$/.test(hash);
check('contraseña almacenada como hash bcrypt', esBcrypt, esBcrypt ? 'bcrypt' : hash === STRONG_PASSWORD ? 'texto plano' : 'formato no bcrypt');

const cuenta = psql(`SELECT numero_cuenta FROM clientes WHERE id = ${Number(cliente.body.id)}`);
check('datos bancarios cifrados en reposo', cuenta !== CUENTA, cuenta === CUENTA ? 'legibles en texto plano' : 'no legibles');

const cabecera = psql(`SELECT encode(substring(document from 1 for 4), 'escape') FROM documentos_contrato WHERE contract_id = ${Number(contrato.body.id)}`);
check('documentos cifrados en reposo', cabecera !== '%PDF', cabecera === '%PDF' ? 'PDF legible en la base de datos' : 'no legibles');

const gitleaks = path.resolve('reports', 'security', 'gitleaks.json');
if (fs.existsSync(gitleaks)) {
  const hallazgos = JSON.parse(fs.readFileSync(gitleaks, 'utf8'));
  const archivos = [...new Set(hallazgos.map((h) => h.File))];
  check('cero secretos en el repositorio (Gitleaks)', hallazgos.length === 0, hallazgos.length ? `${hallazgos.length} en ${archivos.slice(0, 5).join(', ')}` : 'sin hallazgos');
} else {
  check('cero secretos en el repositorio (Gitleaks)', false, 'no existe gitleaks.json');
}

saveChecks('at-rest', checks);
