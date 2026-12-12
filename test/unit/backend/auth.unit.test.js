// CP-01 y CP-02 (unitario, backend): autenticacion y validacion de token
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { beforeEach, describe, expect, it } from 'vitest';
import { TEST_SECRET, bearer, mountRouter, query, signToken } from '../../helpers/backend-unit.js';

const auth = mountRouter('auth.js', '/autenticacion');
const clients = mountRouter('clients.js', '/clientes');

beforeEach(() => query.mockReset());

describe('CP-01 · Autenticación con credenciales válidas e inválidas', () => {
  it('(a) credenciales correctas → 200 con JWT firmado y con expiración', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ id: 1, nombre_usuario: 'admin_a', contrasena_hash: 'Clave#Segura1' }] })
      .mockResolvedValueOnce({ rows: [{ id: 3, empresa_id: 7 }] })
      .mockResolvedValueOnce({ rows: [] });
    const res = await request(auth).post('/autenticacion/login').send({ nombre_usuario: 'admin_a', password: 'Clave#Segura1' });
    expect(res.status).toBe(200);
    const decoded = jwt.verify(res.body.token, TEST_SECRET);
    expect(decoded.exp).toBeGreaterThan(decoded.iat);
    expect(decoded.empresaId).toBe(7);
  });

  it('(b)(c) contraseña incorrecta y usuario inexistente → 401 con el MISMO mensaje, sin token', async () => {
    query.mockResolvedValueOnce({ rows: [{ id: 1, nombre_usuario: 'admin_a', contrasena_hash: 'correcta' }] });
    const wrongPass = await request(auth).post('/autenticacion/login').send({ nombre_usuario: 'admin_a', password: 'mala' });
    query.mockResolvedValueOnce({ rows: [] });
    const noUser = await request(auth).post('/autenticacion/login').send({ nombre_usuario: 'fantasma', password: 'x' });
    expect(wrongPass.status).toBe(401);
    expect(noUser.status).toBe(401);
    expect(wrongPass.body.error).toBe(noUser.body.error);
    expect(wrongPass.body.token).toBeUndefined();
    expect(noUser.body.token).toBeUndefined();
  });

  it('(d) campos vacíos → 400 indicando el campo faltante y sin token', async () => {
    query.mockResolvedValue({ rows: [] });
    const res = await request(auth).post('/autenticacion/login').send({});
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toMatch(/nombre_usuario|password/);
    expect(res.body.token).toBeUndefined();
  });
});

describe('CP-02 · Validación de token (alterado y expirado)', () => {
  it('sin token → 401 y sin consultar la base de datos', async () => {
    const res = await request(clients).get('/clientes/search?name=a');
    expect(res.status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });

  it('token con firma alterada → 401 y sin datos', async () => {
    const t = signToken();
    const [h, p, s] = t.split('.');
    const tampered = `${h}.${p}.${(s[0] === 'A' ? 'B' : 'A') + s.slice(1)}`;
    const res = await request(clients).get('/clientes/search?name=a').set(bearer(tampered));
    expect(res.status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });

  it('token expirado → 401 y sin datos', async () => {
    const res = await request(clients)
      .get('/clientes/search?name=a')
      .set(bearer(signToken({}, { expiresIn: -60 })));
    expect(res.status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });

  it('token válido sin claim empresaId → 401', async () => {
    const t = jwt.sign({ usuarioId: 1 }, TEST_SECRET, { expiresIn: '1h' });
    const res = await request(clients).get('/clientes/search?name=a').set(bearer(t));
    expect(res.status).toBe(401);
  });
});
