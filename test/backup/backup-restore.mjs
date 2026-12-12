// CP-17: respaldo (pg_dump), destruccion del entorno, restauracion en limpio (pg_restore) y
// actualizacion con datos existentes. CP-18: que contienen los respaldos tras suprimir a un titular.
// DESTRUYE la base de datos (docker compose down -v): solo se ejecuta en GitHub Actions.
// Uso: node backup/backup-restore.mjs
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  API_URL,
  FILES,
  STRONG_PASSWORD,
  api,
  authHeader,
  createAdminSession,
  createCliente,
  createContrato,
  login,
  uid,
} from '../helpers/api.js';
import { saveChecks } from '../helpers/checks.mjs';

if (process.env.GITHUB_ACTIONS !== 'true') {
  console.error('Esta prueba borra la base de datos y los documentos: solo se ejecuta en GitHub Actions.');
  process.exit(2);
}

const RTO_MAX_S = 4 * 3600;
const root = path.resolve('..');
const uploads = path.join(root, 'BACKEND', 'uploads', 'contracts');
const work = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP || os.tmpdir(), 'atlas-backup-'));
const reportDir = path.resolve('reports', 'backup');
const checks = [];
const check = (title, passed, detail) => checks.push({ cp: 'CP-17', title, passed, detail });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (data) => crypto.createHash('sha256').update(data).digest('hex');

const compose = (args, options = {}) =>
  execFileSync('docker', ['compose', ...args], { cwd: root, maxBuffer: 1 << 28, ...options });
const db = (args, options) => compose(['exec', '-T', 'atlas-postgres', ...args], options);
const sql = (query, database = 'atlas') => db(['psql', '-U', 'postgres', '-d', database, '-At', '-c', query], { encoding: 'utf8' }).trim();
const pgDump = () => db(['pg_dump', '-U', 'postgres', '-d', 'atlas', '-Fc']);
const pgRestore = (database, dump) => db(['pg_restore', '-U', 'postgres', '-d', database, '--exit-on-error'], { input: dump });
const publicTables = (database) => sql("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY 1", database).split('\n');

async function waitFor(name, probe) {
  for (let i = 0; i < 60; i++) {
    try {
      await probe();
      return;
    } catch {
      await sleep(2000);
    }
  }
  throw new Error(`${name} no respondió a tiempo`);
}
// -h 127.0.0.1: el servidor temporal de inicializacion no escucha por TCP
const waitDb = () => waitFor('PostgreSQL', () => db(['pg_isready', '-h', '127.0.0.1', '-U', 'postgres'], { stdio: 'ignore' }));
const waitApi = () =>
  waitFor('La API', async () => {
    const res = await fetch(`${API_URL}/`);
    if (!res.ok) throw new Error(String(res.status));
  });

const listFiles = (dir) =>
  fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()) : [];

/** Conteo y suma de verificacion por tabla y por documento del volumen. */
function snapshot() {
  const data = {};
  for (const table of publicTables()) {
    data[`tabla ${table}`] = sql(`SELECT count(*) || ' · ' || md5(coalesce(string_agg(t::text, E'\\n' ORDER BY t::text), '')) FROM public."${table}" t`);
  }
  for (const file of listFiles(uploads)) {
    const full = path.join(file.parentPath, file.name);
    data[`documento ${path.relative(uploads, full)}`] = sha(fs.readFileSync(full));
  }
  return data;
}

const differences = (before, after) =>
  [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => before[k] !== after[k]);

function compare(title, before, after) {
  const diff = differences(before, after);
  check(title, diff.length === 0, diff.length ? `difieren: ${diff.join(', ')}` : `${Object.keys(before).length} elementos idénticos`);
}

async function backupAndRestore() {
  const admin = await createAdminSession('cp17');
  const cliente = (await createCliente(admin.token)).body;
  const contrato = (await createContrato(admin.token, cliente.id, {}, FILES.pdf)).body;
  fs.mkdirSync(uploads, { recursive: true });
  fs.writeFileSync(path.join(uploads, 'cp17-marker.pdf'), FILES.pdf.data);

  // Respaldo con las escrituras detenidas
  compose(['stop', 'atlas-backend', 'atlas-frontend']);
  const before = snapshot();
  const backupStart = Date.now();
  const dump = pgDump();
  fs.writeFileSync(path.join(work, 'atlas.dump'), dump);
  fs.cpSync(uploads, path.join(work, 'uploads'), { recursive: true });
  const backupAt = Date.now();

  // Destruccion y restauracion en un entorno limpio
  const destroyedAt = Date.now();
  compose(['down', '-v']);
  for (const entry of fs.readdirSync(uploads)) fs.rmSync(path.join(uploads, entry), { recursive: true, force: true });
  compose(['up', '-d', 'atlas-postgres']);
  await waitDb();
  db(['dropdb', '-U', 'postgres', '--force', 'atlas']);
  db(['createdb', '-U', 'postgres', 'atlas']);
  pgRestore('atlas', fs.readFileSync(path.join(work, 'atlas.dump')));
  fs.cpSync(path.join(work, 'uploads'), uploads, { recursive: true });
  const restored = snapshot();
  compose(['up', '-d']);
  await waitApi();
  const rto = (Date.now() - destroyedAt) / 1000;

  compare('restauración sin pérdida de registros ni documentos', before, restored);
  check('RTO ≤ 4 h', rto <= RTO_MAX_S, `servicio restaurado en ${rto.toFixed(0)} s`);

  const session = await login(admin.nombre_usuario, STRONG_PASSWORD);
  const file = await api()
    .get(`/contratos/${contrato.id}/file`)
    .set(authHeader(session.body.token))
    .buffer(true)
    .parse((res, done) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => done(null, Buffer.concat(chunks)));
    });
  check('el documento restaurado se descarga sin alteraciones', file.status === 200 && sha(file.body) === sha(FILES.pdf.data), `HTTP ${file.status}`);
  const nuevo = await createCliente(session.body.token);
  check('tras restaurar se pueden crear registros nuevos', nuevo.status === 201, `HTTP ${nuevo.status}`);

  // Actualizacion de las imagenes conservando el volumen de datos
  const beforeUpdate = snapshot();
  compose(['up', '-d', '--build', '--force-recreate'], { stdio: 'inherit' });
  await waitDb();
  await waitApi();
  compare('la actualización de la imagen conserva los datos', beforeUpdate, snapshot());

  return { before, restored, rto, backupSeconds: (backupAt - backupStart) / 1000, dumpBytes: dump.length };
}

/** Restaura un respaldo en una base desechable y cuenta lo que queda del titular. */
function inspectBackup(dump, values, contractId) {
  const database = 'atlas_verify';
  db(['createdb', '-U', 'postgres', database]);
  try {
    pgRestore(database, dump);
    let rows = 0;
    for (const table of publicTables(database)) {
      const match = values.map((v) => `strpos(t::text, '${v}') > 0`).join(' OR ');
      rows += Number(sql(`SELECT count(*) FROM public."${table}" t WHERE ${match}`, database));
    }
    const documents = Number(sql(`SELECT count(*) FROM documentos_contrato WHERE contract_id = ${Number(contractId)}`, database));
    return { rows, documents };
  } finally {
    db(['dropdb', '-U', 'postgres', '--force', database]);
  }
}

/** CP-18: tras la supresion, el respaldo nuevo no debe contener al titular; los anteriores aun lo tienen. */
async function reviewBackupsAfterDeletion() {
  const id = uid();
  const titular = { nombre: `Titular ${id}`, correo: `titular_${id}@atlas-test.cl`, numero_cuenta: `CTA-${id}` };
  const admin = await createAdminSession('cp18');
  const cliente = (await createCliente(admin.token, titular)).body;
  const contrato = (await createContrato(admin.token, cliente.id, {}, FILES.pdf)).body;
  const previous = pgDump();

  for (const route of [`/contratos/${contrato.id}`, `/clientes/${cliente.id}`]) {
    const res = await api().delete(route).set(authHeader(admin.token));
    if (res.status !== 200) throw new Error(`DELETE ${route} respondió ${res.status}`);
  }

  const values = Object.values(titular);
  const after = inspectBackup(pgDump(), values, contrato.id);
  checks.push({
    cp: 'CP-18',
    title: 'el respaldo posterior a la supresión no contiene datos ni documentos del titular',
    passed: after.rows === 0 && after.documents === 0,
    detail: `${after.rows} filas y ${after.documents} documentos`,
  });
  const before = inspectBackup(previous, values, contrato.id);
  checks.push({
    cp: 'CP-18',
    title: 'observación: los respaldos anteriores deben caducar según un plazo de conservación',
    passed: false,
    pending: true,
    detail: `el respaldo previo a la supresión aún tiene ${before.rows} filas y ${before.documents} documentos del titular`,
  });
}

/** Revisiones de configuracion: programacion, documentacion y monitoreo del respaldo y del servicio. */
function reviewConfiguration() {
  // sql/ queda fuera: el volcado inicial menciona pg_dump en su encabezado y no es un respaldo programado
  const sources = ['docker-compose.yml', 'BACKEND/Dockerfile', 'BACKEND/package.json']
    .concat(fs.readdirSync(path.join(root, 'BACKEND', 'src'), { recursive: true }).map((f) => `BACKEND/src/${f}`))
    .map((f) => path.join(root, f))
    .filter((f) => fs.existsSync(f) && fs.statSync(f).isFile());
  const scheduled = sources.some((f) => /pg_dump|pg_basebackup|wal-g|pgbackrest/i.test(fs.readFileSync(f, 'utf8')));
  check('RPO ≤ 24 h: existe un respaldo programado', scheduled, scheduled ? 'hay un mecanismo de respaldo' : 'el producto no programa respaldos: el RPO no está garantizado');

  const docs = ['README.md', 'BACKEND/README.md']
    .concat(fs.existsSync(path.join(root, 'docs')) ? fs.readdirSync(path.join(root, 'docs'), { recursive: true }).map((f) => `docs/${f}`) : [])
    .filter((f) => f.endsWith('.md') && fs.existsSync(path.join(root, f)));
  const policy = docs.find((f) => /pol[ií]tica de respaldo|backup policy/i.test(fs.readFileSync(path.join(root, f), 'utf8')));
  check('política de respaldo documentada', Boolean(policy), policy || 'no se encontró en README ni en docs/');

  const config = JSON.parse(compose(['config', '--format', 'json'], { encoding: 'utf8' }));
  const without = Object.entries(config.services)
    .filter(([, s]) => !s.healthcheck)
    .map(([name]) => name);
  check('NFR-DIS-1: cada servicio tiene monitoreo (healthcheck)', without.length === 0, without.length ? `sin healthcheck: ${without.join(', ')}` : 'todos');
  checks.push({ cp: 'CP-17', title: 'NFR-DIS-1: disponibilidad mensual del 99,5 %', passed: false, pending: true, detail: 'requiere operación en producción' });
}

let result;
try {
  result = await backupAndRestore();
} catch (error) {
  check('el ciclo de respaldo y restauración termina', false, error.message.split('\n')[0]);
}
try {
  await reviewBackupsAfterDeletion();
} catch (error) {
  checks.push({ cp: 'CP-18', title: 'la revisión de los respaldos tras la supresión termina', passed: false, detail: error.message.split('\n')[0] });
}
reviewConfiguration();

fs.mkdirSync(reportDir, { recursive: true });
let md = '| Caso | Verificación | Resultado | Detalle |\n|---|---|---|---|\n';
for (const c of checks) md += `| ${c.cp} | ${c.title} | ${c.pending ? '🟡 Pendiente' : c.passed ? '✅' : '❌'} | ${c.detail} |\n`;
if (result) {
  md += `\nRespaldo: ${(result.dumpBytes / 1024).toFixed(0)} KiB en ${result.backupSeconds.toFixed(1)} s. Restauración completa en ${result.rto.toFixed(0)} s.\n`;
  md += '\n| Elemento | Antes | Restaurado |\n|---|---|---|\n';
  for (const [key, value] of Object.entries(result.before)) md += `| ${key} | ${value} | ${result.restored[key] ?? '—'} |\n`;
}
fs.writeFileSync(path.join(reportDir, 'resumen.md'), md);
fs.rmSync(work, { recursive: true, force: true });
saveChecks('backup', checks);
