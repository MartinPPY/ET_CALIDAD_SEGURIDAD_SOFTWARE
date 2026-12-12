// CP-01 y CP-02 (integracion API): autenticacion y sesion contra el backend real
import { describe, expect, inject, it } from 'vitest';
import jwt from 'jsonwebtoken';
import { STRONG_PASSWORD, api, authHeader, expiredToken, login, registerCompany, tamperToken } from '../helpers/api.js';

const fx = inject('fixtures');

describe('CP-01 · Autenticación con credenciales válidas e inválidas', () => {
  let user;
  it('(a) credenciales correctas → 200 con JWT firmado y con expiración; respuesta < 300 ms', async () => {
    const { body } = await registerCompany('cp01');
    user = body.usuario;
    const t0 = Date.now();
    const res = await login(user.nombre_usuario, STRONG_PASSWORD);
    const elapsed = Date.now() - t0;
    expect(res.status).toBe(200);
    const decoded = jwt.decode(res.body.token);
    expect(decoded.exp).toBeGreaterThan(decoded.iat);
    expect(elapsed, `Criterio de aceptación: < 300 ms (obtenido ${elapsed} ms)`).toBeLessThan(300);
  });

  it('(b)(c) contraseña incorrecta y usuario inexistente → 401 con el mismo mensaje y sin token', async () => {
    const wrong = await login(user.nombre_usuario, 'incorrecta');
    const ghost = await login('usuario_inexistente_xyz', 'cualquiera');
    expect(wrong.status).toBe(401);
    expect(ghost.status).toBe(401);
    expect(wrong.body).toEqual(ghost.body);
    expect(wrong.body.token).toBeUndefined();
    expect(ghost.body.token).toBeUndefined();
  });

  it('(d) campos vacíos → 400 indicando el campo faltante y sin token', async () => {
    const res = await api().post('/autenticacion/login').send({});
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toMatch(/nombre_usuario|password/);
    expect(res.body.token).toBeUndefined();
  });
});

describe('CP-02 · Cierre de sesión y revocación del token', () => {
  const listar = (token) => api().get('/clientes/search?name=').set(authHeader(token));

  it('el cierre de sesión se confirma (POST /autenticacion/logout)', async () => {
    const res = await api().post('/autenticacion/logout').set(authHeader(fx.adminA.token));
    expect(res.status).toBeLessThan(300);
  });

  it('el token revocado tras el cierre de sesión responde 401 y no entrega datos', async () => {
    const { body } = await registerCompany('cp02');
    const session = await login(body.usuario.nombre_usuario, STRONG_PASSWORD);
    const token = session.body.token;
    await api().post('/autenticacion/logout').set(authHeader(token));
    const res = await listar(token);
    expect(res.status).toBe(401);
    expect(Array.isArray(res.body)).toBe(false);
  });

  it('token con firma alterada → 401 sin datos', async () => {
    const res = await listar(tamperToken(fx.adminA.token));
    expect(res.status).toBe(401);
    expect(Array.isArray(res.body)).toBe(false);
  });

  it('token expirado → 401 sin datos', async () => {
    const res = await listar(expiredToken({ usuarioId: 1, empresaId: fx.adminA.empresaId, nombreUsuario: 'x' }));
    expect(res.status).toBe(401);
    expect(Array.isArray(res.body)).toBe(false);
  });
});
