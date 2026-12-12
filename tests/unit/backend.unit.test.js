import { createRequire } from 'node:module';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';

const require = createRequire(import.meta.url);

process.env.JWT_SECRET = 'unit-test-secret';

const mockQuery = vi.fn();
const dbPath = require.resolve('../../BACKEND/src/db.js');
require.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: { pool: { query: mockQuery } },
};

const usersRouter = require('../../BACKEND/src/routes/users.js');
const empresaUsuariosRouter = require('../../BACKEND/src/routes/empresa_usuarios.js');
const clientsRouter = require('../../BACKEND/src/routes/clients.js');
const contractsRouter = require('../../BACKEND/src/routes/contracts.js');

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/usuarios', usersRouter);
  app.use('/empresa-usuarios', empresaUsuariosRouter);
  app.use('/clientes', clientsRouter);
  app.use('/contratos', contractsRouter);
  return app;
}

function signToken(payload = { usuarioId: 5, nombreUsuario: 'admin_atlas', empresaId: 7, empresaUsuarioId: 3 }) {
  return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '1h' });
}

describe('Atlas Backend Unit Suite — Route Guards, Validation & Domain Mapping', () => {
  const app = buildApp();

  beforeEach(() => {
    mockQuery.mockReset();
  });

  it('CP-UNIT-BE-01: GET /usuarios rejects request without Bearer token (401) and never queries pool.query', async () => {
    const res = await request(app).get('/usuarios');

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('No autorizado');
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('CP-UNIT-BE-02: GET /usuarios rejects JWT missing empresaId claim (401)', async () => {
    const tokenWithoutCompany = signToken({ usuarioId: 5, nombreUsuario: 'orphan_user' });

    const res = await request(app)
      .get('/usuarios')
      .set('Authorization', `Bearer ${tokenWithoutCompany}`);

    expect(res.status).toBe(401);
    expect(res.body.glosa).toMatch(/sin empresa asociada/i);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('CP-UNIT-BE-03: GET /usuarios with valid JWT (empresaId: 7) queries pool.query passing [7] and returns 200 with mocked user list', async () => {
    const mockedUsers = [
      { id: 10, nombre_usuario: 'analista.atlas', correo: 'analista@atlas.cl', created_at: '2026-01-10T10:00:00Z' },
    ];
    mockQuery.mockResolvedValueOnce({ rows: mockedUsers });

    const res = await request(app)
      .get('/usuarios')
      .set('Authorization', `Bearer ${signToken()}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(mockedUsers);
    expect(mockQuery).toHaveBeenCalledTimes(1);
    expect(mockQuery.mock.calls[0][1]).toEqual([7]);
  });

  it('CP-UNIT-BE-04: POST /empresa-usuarios returns 400 when rol_id is omitted (El campo rol_id es requerido)', async () => {
    const res = await request(app)
      .post('/empresa-usuarios')
      .set('Authorization', `Bearer ${signToken()}`)
      .send({ usuario_id: 12 });

    expect(res.status).toBe(400);
    expect(res.body.glosa).toBe('El campo rol_id es requerido');
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('CP-UNIT-BE-05: POST /empresa-usuarios returns 400 when neither usuario_id nor complete new-user fields are sent', async () => {
    const res = await request(app)
      .post('/empresa-usuarios')
      .set('Authorization', `Bearer ${signToken()}`)
      .send({ rol_id: 2, nombre_usuario: 'usuario.incompleto' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Datos inválidos');
    expect(res.body.glosa).toMatch(/Debe proporcionar usuario_id/i);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('CP-UNIT-BE-06: POST /empresa-usuarios with valid JWT + { usuario_id: 12, rol_id: 2 } inserts link + audit log via pool.query and returns 201', async () => {
    const createdLink = { id: 44, empresa_id: 7, usuario_id: 12, rol_id: 2 };
    mockQuery
      .mockResolvedValueOnce({ rows: [createdLink] })
      .mockResolvedValueOnce({ rows: [] });

    const res = await request(app)
      .post('/empresa-usuarios')
      .set('Authorization', `Bearer ${signToken()}`)
      .send({ usuario_id: 12, rol_id: 2 });

    expect(res.status).toBe(201);
    expect(res.body).toEqual(createdLink);
    expect(mockQuery).toHaveBeenCalledTimes(2);
    expect(mockQuery.mock.calls[0][0]).toContain('INSERT INTO empresa_usuarios');
    expect(mockQuery.mock.calls[0][1]).toEqual([7, 12, 2]);
    expect(mockQuery.mock.calls[1][0]).toContain('INSERT INTO auditoria');
  });

  it('CP-UNIT-BE-07: GET /clientes/:id returns 404 when pool.query returns empty rows: [] (client missing or belongs to another company)', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const res = await request(app)
      .get('/clientes/999')
      .set('Authorization', `Bearer ${signToken()}`);

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('No encontrado');
    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining('WHERE id=$1 AND empresa_id = $2'),
      ['999', 7],
    );
  });

  it('CP-UNIT-BE-08: GET /contratos/estados tags first query rows with estado: "por_vencer" and second query rows with estado: "vencido"', async () => {
    mockQuery
      .mockResolvedValueOnce({
        rows: [{ id: 101, cliente_id: 30, titulo: 'Contrato SLA Cloud', fecha_fin: '2026-12-25' }],
      })
      .mockResolvedValueOnce({
        rows: [{ id: 102, cliente_id: 31, titulo: 'Contrato Soporte Legacy', fecha_fin: '2026-11-01' }],
      });

    const res = await request(app)
      .get('/contratos/estados')
      .set('Authorization', `Bearer ${signToken()}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      expect.objectContaining({ id: 101, titulo: 'Contrato SLA Cloud', estado: 'por_vencer' }),
      expect.objectContaining({ id: 102, titulo: 'Contrato Soporte Legacy', estado: 'vencido' }),
    ]);
    expect(mockQuery).toHaveBeenCalledTimes(2);
  });
});
