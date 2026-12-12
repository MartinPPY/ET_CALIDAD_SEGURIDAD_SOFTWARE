import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';

const { Pool } = pg;

const API_BASE = process.env.ATLAS_API_URL || 'http://localhost:4450';
const DB_URL = process.env.ATLAS_DB_URL || 'postgres://postgres:postgres@localhost:15432/atlas';

describe('Atlas OWASP Top 10 Dynamic Security Suite — Normative AppSec Verification', () => {
  const secTag = `qa_sec_${Date.now()}`;
  const rawPassword = 'AtlasSecAudit!2026';
  const username = `${secTag}_auditor`;

  let pool;
  let usuarioAId;
  let empresaAId;
  let empresaUsuarioAId;
  let clienteAId;
  let contratoAId;
  let tokenA;
  let targetUserId = 1;
  let targetEmpresaUsuarioId = 1;
  const extraContractIds = [];
  const extraAuditIds = [];

  beforeAll(async () => {
    pool = new Pool({ connectionString: DB_URL });

    const regRes = await fetch(`${API_BASE}/empresas`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        usuario: {
          nombre_usuario: username,
          contrasena_hash: rawPassword,
          correo: `${username}@atlas-sec.cl`,
        },
        empresa: {
          nombre: `Empresa Sec ${secTag}`,
          direccion: 'Av. Seguridad 401',
          telefono: '+56988887777',
          correo: `sec_${secTag}@atlas-sec.cl`,
        },
      }),
    });
    const regBody = await regRes.json();
    usuarioAId = regBody.usuario.id;
    empresaAId = regBody.empresa.id;

    const linkRow = await pool.query(
      'SELECT id FROM empresa_usuarios WHERE empresa_id = $1 AND usuario_id = $2 LIMIT 1',
      [empresaAId, usuarioAId],
    );
    empresaUsuarioAId = linkRow.rows[0]?.id;

    const userOne = await pool.query('SELECT id FROM usuarios WHERE id = 1');
    targetUserId = userOne.rows.length > 0 ? 1 : usuarioAId;

    const linkOne = await pool.query('SELECT id FROM empresa_usuarios WHERE id = 1');
    targetEmpresaUsuarioId = linkOne.rows.length > 0 ? 1 : empresaUsuarioAId;

    const loginRes = await fetch(`${API_BASE}/autenticacion/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nombre_usuario: username, password: rawPassword }),
    });
    tokenA = (await loginRes.json()).token;

    const clientRes = await fetch(`${API_BASE}/clientes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({
        nombre: `Cliente Confidencial ${secTag}`,
        correo: `confidencial_${secTag}@atlas-sec.cl`,
        telefono: '+56229998888',
        direccion: 'Las Condes',
        es_empresa: true,
      }),
    });
    clienteAId = (await clientRes.json()).id;

    const form = new FormData();
    form.append('cliente_id', String(clienteAId));
    form.append('titulo', `Contrato Confidencial ${secTag}`);
    form.append('descripcion', 'Documento reservado de auditoria');
    form.append('fecha_inicio', '2026-01-01');
    form.append('fecha_fin', '2026-12-31');
    form.append(
      'file',
      new Blob(['%PDF-1.4 CONFIDENCIAL ATLAS NDA'], { type: 'application/pdf' }),
      'nda-confidencial.pdf',
    );

    const contractRes = await fetch(`${API_BASE}/contratos`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: form,
    });
    contratoAId = (await contractRes.json()).id;
  }, 25000);

  afterAll(async () => {
    if (!pool) return;
    const allContractIds = [contratoAId, ...extraContractIds].filter(Boolean);

    try {
      if (allContractIds.length > 0) {
        await pool.query('DELETE FROM documentos_contrato WHERE contract_id = ANY($1::int[])', [allContractIds]);
        await pool.query('DELETE FROM contratos WHERE id = ANY($1::int[])', [allContractIds]);
      }
      if (clienteAId) {
        await pool.query('DELETE FROM clientes WHERE id = $1', [clienteAId]);
      }
      if (empresaAId || usuarioAId) {
        await pool.query(
          'DELETE FROM empresa_usuarios WHERE empresa_id = $1 OR usuario_id = $2',
          [empresaAId ?? -1, usuarioAId ?? -1],
        );
      }
      if (empresaAId) {
        await pool.query('DELETE FROM empresas WHERE id = $1', [empresaAId]);
      }
      if (usuarioAId) {
        await pool.query('DELETE FROM usuarios WHERE id = $1', [usuarioAId]);
      }
      if (extraAuditIds.length > 0) {
        await pool.query('DELETE FROM auditoria WHERE id = ANY($1::int[])', [extraAuditIds]);
      }
      await pool.query(
        'DELETE FROM auditoria WHERE usuario_id = $1 OR accion LIKE $2',
        [username, `%${secTag}%`],
      );
    } finally {
      await pool.end();
    }
  });

  it('CP-SEC-01 (OWASP A01 - Broken Access Control on Users): Unauthenticated GET /usuarios/1 MUST return 401 or 403', async () => {
    const res = await fetch(`${API_BASE}/usuarios/${targetUserId}`);

    expect(
      [401, 403],
      `Vulnerability detected: unauthenticated GET /usuarios/${targetUserId} returned HTTP ${res.status} leaking user PII`,
    ).toContain(res.status);
  });

  it('CP-SEC-02 (OWASP A01 - IDOR & Confidential PDF Leak on Contracts): Unauthenticated GET /contratos/:id/file MUST return 401 or 403', async () => {
    const res = await fetch(`${API_BASE}/contratos/${contratoAId}/file`);

    expect(
      [401, 403],
      `Vulnerability detected: unauthenticated GET /contratos/${contratoAId}/file returned HTTP ${res.status} (${res.headers.get('content-type')}) exposing confidential PDF`,
    ).toContain(res.status);
  });

  it('CP-SEC-03 (OWASP A01 - Unauthenticated Audit Log Dump & Injection): Unauthenticated GET /auditoria and POST /auditoria MUST return 401 or 403', async () => {
    const getRes = await fetch(`${API_BASE}/auditoria`);
    const postRes = await fetch(`${API_BASE}/auditoria`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accion: `AUDIT_TAMPER_CHECK_${secTag}`,
        detalles: 'Unauthenticated audit log injection verification',
      }),
    });

    if (postRes.status === 201) {
      const created = await postRes.clone().json();
      if (created?.id) extraAuditIds.push(created.id);
    }

    expect.soft(
      [401, 403],
      `Vulnerability detected: unauthenticated GET /auditoria returned HTTP ${getRes.status} dumping full system audit trail`,
    ).toContain(getRes.status);

    expect.soft(
      [401, 403],
      `Vulnerability detected: unauthenticated POST /auditoria returned HTTP ${postRes.status} allowing forged audit entries`,
    ).toContain(postRes.status);
  });

  it('CP-SEC-04 (OWASP A01 - Unauthenticated Company & Role Enumeration): Unauthenticated GET /empresas and GET /roles MUST return 401 or 403', async () => {
    const empresasRes = await fetch(`${API_BASE}/empresas`);
    const rolesRes = await fetch(`${API_BASE}/roles`);

    expect.soft(
      [401, 403],
      `Vulnerability detected: unauthenticated GET /empresas returned HTTP ${empresasRes.status} exposing all tenant companies`,
    ).toContain(empresasRes.status);

    expect.soft(
      [401, 403],
      `Vulnerability detected: unauthenticated GET /roles returned HTTP ${rolesRes.status} exposing system roles`,
    ).toContain(rolesRes.status);
  });

  it('CP-SEC-05 (OWASP A01 - Privilege Escalation on /empresa-usuarios/:id): Unauthenticated GET /empresa-usuarios/1 MUST return 401 or 403', async () => {
    const res = await fetch(`${API_BASE}/empresa-usuarios/${targetEmpresaUsuarioId}`);

    expect(
      [401, 403],
      `Vulnerability detected: unauthenticated GET /empresa-usuarios/${targetEmpresaUsuarioId} returned HTTP ${res.status} exposing tenant-role mapping`,
    ).toContain(res.status);
  });

  it('CP-SEC-06 (OWASP A02 - Cryptographic Failure / Plaintext Passwords in DB): usuarios.contrasena_hash MUST be salted cryptographic hash, not plaintext', async () => {
    const dbRes = await pool.query('SELECT contrasena_hash FROM usuarios WHERE id = $1', [usuarioAId]);
    const storedValue = dbRes.rows[0]?.contrasena_hash;

    expect.soft(
      storedValue,
      'Vulnerability detected: usuarios.contrasena_hash stores the raw password in plaintext',
    ).not.toBe(rawPassword);

    expect.soft(
      storedValue,
      `Vulnerability detected: usuarios.contrasena_hash ("${storedValue}") does not match bcrypt/argon2 hash format`,
    ).toMatch(/^\$2[aby]\$\d{2}\$|^\$argon2/);
  });

  it('CP-SEC-07 (OWASP A04/A05 - Unrestricted Malicious File Upload): POST /contratos MUST reject non-PDF HTML/script upload with 400 or 415', async () => {
    const htmlPayload = '<!doctype html><html><body><script>window.__atlasProbe = 1;</script></body></html>';
    const form = new FormData();
    form.append('cliente_id', String(clienteAId));
    form.append('titulo', `Contrato Upload HTML ${secTag}`);
    form.append('descripcion', 'Prueba validacion MIME y magic bytes');
    form.append('fecha_inicio', '2026-01-01');
    form.append('fecha_fin', '2026-12-31');
    form.append('file', new Blob([htmlPayload], { type: 'text/html' }), 'malicious-contract.html');

    const res = await fetch(`${API_BASE}/contratos`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: form,
    });

    if (res.status === 201) {
      const body = await res.clone().json();
      if (body?.id) extraContractIds.push(body.id);
    }

    expect(
      [400, 415, 422],
      `Vulnerability detected: POST /contratos accepted text/html script file upload with HTTP ${res.status}`,
    ).toContain(res.status);
  });

  it('CP-SEC-08 (OWASP A05 - Internal Database Error Disclosure & Missing Security Headers): API MUST mask SQL glosa errors, enforce nosniff, and restrict wildcard CORS', async () => {
    const res = await fetch(`${API_BASE}/usuarios/invalid-integer-probe`, {
      headers: { Origin: 'https://untrusted-origin.example' },
    });
    const body = await res.json();

    expect.soft(
      body.glosa ?? '',
      `Vulnerability detected: HTTP 500 response leaked raw PostgreSQL error in glosa ("${body.glosa}")`,
    ).not.toMatch(/invalid input syntax|integer|postgres|sql|relation/i);

    expect.soft(
      res.headers.get('x-content-type-options'),
      'Vulnerability detected: missing X-Content-Type-Options: nosniff header (Helmet not configured)',
    ).toBe('nosniff');

    expect.soft(
      res.headers.get('access-control-allow-origin'),
      'Vulnerability detected: permissive wildcard Access-Control-Allow-Origin: * enabled globally',
    ).not.toBe('*');
  });
});
