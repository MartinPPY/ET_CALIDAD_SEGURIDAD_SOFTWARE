import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import pg from 'pg';

const { Pool } = pg;

const API_BASE = process.env.ATLAS_API_URL || 'http://localhost:4450';
const DB_URL = process.env.ATLAS_DB_URL || 'postgres://postgres:postgres@localhost:15432/atlas';

describe('Atlas Backend Integration Suite — Live REST API & PostgreSQL Persistence', () => {
  const runTag = `qa_int_${Date.now()}`;
  const passwordA = 'AtlasIntPass#2026';
  const passwordB = 'AtlasTenantB#2026';
  const usernameA = `${runTag}_admin_a`;
  const usernameB = `${runTag}_admin_b`;

  let pool;
  let empresaAId;
  let usuarioAId;
  let tokenA;
  let empresaBId;
  let usuarioBId;
  let tokenB;
  let clienteAId;
  let clienteBId;
  let contratoAId;

  beforeAll(() => {
    pool = new Pool({ connectionString: DB_URL });
  });

  afterAll(async () => {
    if (!pool) return;
    const contractIds = [contratoAId].filter(Boolean);
    const clientIds = [clienteAId, clienteBId].filter(Boolean);
    const companyIds = [empresaAId, empresaBId].filter(Boolean);
    const userIds = [usuarioAId, usuarioBId].filter(Boolean);
    const usernames = [usernameA, usernameB];

    try {
      if (contractIds.length > 0) {
        await pool.query('DELETE FROM documentos_contrato WHERE contract_id = ANY($1::bigint[])', [contractIds]);
        await pool.query('DELETE FROM contratos WHERE id = ANY($1::bigint[])', [contractIds]);
      }
      if (clientIds.length > 0) {
        await pool.query('DELETE FROM clientes WHERE id = ANY($1::bigint[])', [clientIds]);
      }
      if (companyIds.length > 0 || userIds.length > 0) {
        await pool.query(
          'DELETE FROM empresa_usuarios WHERE empresa_id = ANY($1::bigint[]) OR usuario_id = ANY($2::bigint[])',
          [companyIds, userIds],
        );
      }
      if (companyIds.length > 0) {
        await pool.query('DELETE FROM empresas WHERE id = ANY($1::bigint[])', [companyIds]);
      }
      if (userIds.length > 0) {
        await pool.query('DELETE FROM usuarios WHERE id = ANY($1::bigint[])', [userIds]);
      }
      await pool.query(
        'DELETE FROM auditoria WHERE usuario_id = ANY($1::text[]) OR accion LIKE $2',
        [usernames, `%${runTag}%`],
      );
    } finally {
      await pool.end();
    }
  });

  it('CP-INT-BE-01: Healthcheck GET / returns 200 { name: "Atlas", status: "ok" } and /openapi.json serves valid OpenAPI spec', async () => {
    const healthRes = await fetch(`${API_BASE}/`);
    expect(healthRes.status).toBe(200);
    const healthBody = await healthRes.json();
    expect(healthBody).toEqual({ name: 'Atlas', status: 'ok' });

    const specRes = await fetch(`${API_BASE}/openapi.json`);
    expect(specRes.status).toBe(200);
    const specBody = await specRes.json();
    expect(specBody.openapi).toMatch(/^3\./);
    expect(specBody.paths).toBeDefined();
  });

  it(
    'CP-INT-BE-02: POST /empresas registers Company A + Admin User A (201) and POST /autenticacion/login returns valid JWT and records LOGIN in auditoria',
    async () => {
      const registerRes = await fetch(`${API_BASE}/empresas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          usuario: {
            nombre_usuario: usernameA,
            contrasena_hash: passwordA,
            correo: `${usernameA}@atlas-qa.cl`,
          },
          empresa: {
            nombre: `Empresa QA A ${runTag}`,
            direccion: 'Av. Providencia 1234',
            telefono: '+56911112222',
            correo: `contacto_a_${runTag}@atlas-qa.cl`,
          },
        }),
      });

      expect(registerRes.status).toBe(201);
      const registerBody = await registerRes.json();
      usuarioAId = registerBody.usuario.id;
      empresaAId = registerBody.empresa.id;
      expect(Number(usuarioAId)).toBeGreaterThan(0);
      expect(Number(empresaAId)).toBeGreaterThan(0);

      const loginRes = await fetch(`${API_BASE}/autenticacion/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre_usuario: usernameA,
          password: passwordA,
        }),
      });

      expect(loginRes.status).toBe(200);
      const loginBody = await loginRes.json();
      expect(loginBody.token).toBeTypeOf('string');
      tokenA = loginBody.token;

      const decoded = jwt.decode(tokenA);
      expect(decoded).toMatchObject({
        usuarioId: usuarioAId,
        nombreUsuario: usernameA,
        empresaId: empresaAId,
      });
      expect(Number(decoded.empresaUsuarioId)).toBeGreaterThan(0);

      const auditCheck = await pool.query(
        'SELECT accion FROM auditoria WHERE usuario_id = $1 AND accion LIKE $2 ORDER BY id DESC LIMIT 1',
        [usernameA, 'LOGIN:%'],
      );
      expect(auditCheck.rows.length).toBe(1);
    },
    25000,
  );

  it(
    'CP-INT-BE-03: Invalid credentials on POST /autenticacion/login return 401',
    async () => {
      const res = await fetch(`${API_BASE}/autenticacion/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre_usuario: usernameA,
          password: 'WrongPassword!999',
        }),
      });

      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error).toMatch(/Credenciales inválidas/i);
    },
    20000,
  );

  it(
    'CP-INT-BE-04: Multi-tenant Client lifecycle & isolation across Company A and Company B on /clientes',
    async () => {
      const regB = await fetch(`${API_BASE}/empresas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          usuario: {
            nombre_usuario: usernameB,
            contrasena_hash: passwordB,
            correo: `${usernameB}@atlas-qa.cl`,
          },
          empresa: {
            nombre: `Empresa QA B ${runTag}`,
            direccion: 'Av. Apoquindo 4500',
            telefono: '+56933334444',
            correo: `contacto_b_${runTag}@atlas-qa.cl`,
          },
        }),
      });
      expect(regB.status).toBe(201);
      const regBData = await regB.json();
      usuarioBId = regBData.usuario.id;
      empresaBId = regBData.empresa.id;

      const loginB = await fetch(`${API_BASE}/autenticacion/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre_usuario: usernameB, password: passwordB }),
      });
      expect(loginB.status).toBe(200);
      tokenB = (await loginB.json()).token;

      const createClientA = await fetch(`${API_BASE}/clientes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenA}`,
        },
        body: JSON.stringify({
          nombre: `Cliente Minero A ${runTag}`,
          correo: `clientea_${runTag}@minera.cl`,
          telefono: '+56223456789',
          direccion: 'Santiago Centro',
          es_empresa: true,
        }),
      });
      expect(createClientA.status).toBe(201);
      clienteAId = (await createClientA.json()).id;

      const createClientB = await fetch(`${API_BASE}/clientes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenB}`,
        },
        body: JSON.stringify({
          nombre: `Cliente Naviero B ${runTag}`,
          correo: `clienteb_${runTag}@naviera.cl`,
          telefono: '+56322112233',
          direccion: 'Valparaiso',
          es_empresa: true,
        }),
      });
      expect(createClientB.status).toBe(201);
      clienteBId = (await createClientB.json()).id;

      const listARes = await fetch(`${API_BASE}/clientes`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      expect(listARes.status).toBe(200);
      const listA = await listARes.json();
      expect(listA.some((c) => c.id === clienteAId)).toBe(true);
      expect(listA.some((c) => c.id === clienteBId)).toBe(false);

      const searchARes = await fetch(
        `${API_BASE}/clientes/search?name=${encodeURIComponent(runTag)}`,
        { headers: { Authorization: `Bearer ${tokenA}` } },
      );
      expect(searchARes.status).toBe(200);
      const searchA = await searchARes.json();
      expect(searchA.map((c) => c.id)).toEqual([clienteAId]);

      const crossTenantRes = await fetch(`${API_BASE}/clientes/${clienteBId}`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      expect(crossTenantRes.status).toBe(404);
    },
    30000,
  );

  it(
    'CP-INT-BE-05: Contract + PDF binary persistence on POST /contratos, GET /contratos/:id/file, and GET /contratos/dashboard',
    async () => {
      const pdfContent = '%PDF-1.4 Atlas test';
      const today = new Date();
      const endIn5Days = new Date(today);
      endIn5Days.setDate(today.getDate() + 5);

      const form = new FormData();
      form.append('cliente_id', String(clienteAId));
      form.append('titulo', `Contrato Marco Cloud ${runTag}`);
      form.append('descripcion', 'Contrato integracion PDF bytea');
      form.append('fecha_inicio', today.toISOString().split('T')[0]);
      form.append('fecha_fin', endIn5Days.toISOString().split('T')[0]);
      form.append('file', new Blob([pdfContent], { type: 'application/pdf' }), 'contrato-atlas.pdf');

      const createContractRes = await fetch(`${API_BASE}/contratos`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenA}` },
        body: form,
      });
      expect(createContractRes.status).toBe(201);
      const createdContract = await createContractRes.json();
      contratoAId = createdContract.id;
      expect(Number(contratoAId)).toBeGreaterThan(0);

      const fileRes = await fetch(`${API_BASE}/contratos/${contratoAId}/file`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      expect(fileRes.status).toBe(200);
      expect(fileRes.headers.get('content-type')).toContain('application/pdf');
      const downloadedBuffer = Buffer.from(await fileRes.arrayBuffer());
      expect(downloadedBuffer.toString('utf8')).toBe(pdfContent);

      const dashboardRes = await fetch(`${API_BASE}/contratos/dashboard`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      expect(dashboardRes.status).toBe(200);
      const dashboard = await dashboardRes.json();
      expect(dashboard).toMatchObject({
        totalUsuarios: 1,
        totalClientes: 1,
        contratosVencen7Dias: 1,
        contratosVencen15Dias: 1,
        contratosVencen30Dias: 1,
      });
    },
    20000,
  );
});
