// CP-03 (integracion API): registro, creacion de empresa y rol por defecto
import { describe, expect, it } from 'vitest';
import { STRONG_PASSWORD, api, authHeader, login, registerCompany, uid } from '../helpers/api.js';

describe('CP-03 · Registro de usuario, creación de empresa y rol por defecto', () => {
  it('(a) registro válido → 201; el usuario queda con rol administrador (1) en empresa_usuarios', async () => {
    const { res, body } = await registerCompany('cp03');
    expect(res.status).toBe(201);
    expect(res.body.usuario.nombre_usuario).toBe(body.usuario.nombre_usuario);
    expect(res.body.empresa.nombre).toBe(body.empresa.nombre);

    const session = await login(body.usuario.nombre_usuario, STRONG_PASSWORD);
    const rel = await api().get('/empresa-usuarios').set(authHeader(session.body.token));
    expect(rel.status).toBe(200);
    const mine = rel.body.find((r) => r.usuario_id === res.body.usuario.id);
    expect(mine, 'relación empresa_usuarios del nuevo usuario').toBeTruthy();
    expect(mine.rol_id).toBe(1);
  });

  it('(b) correo ya registrado → rechazo con mensaje de correo duplicado (400/409)', async () => {
    const { body } = await registerCompany('cp03dup');
    const again = await api()
      .post('/empresas')
      .send({
        usuario: { ...body.usuario, nombre_usuario: `otro_${uid()}` },
        empresa: { ...body.empresa, nombre: `Otra ${uid()}` },
      });
    expect([400, 409]).toContain(again.status);
    expect(JSON.stringify(again.body).toLowerCase()).toMatch(/correo|registrad/);
  });

  it('(c) contraseña de 8 caracteres sin símbolo → rechazada y no queda almacenada', async () => {
    const id = uid();
    const nombre_usuario = `debil_${id}`;
    const res = await api()
      .post('/empresas')
      .send({
        usuario: { nombre_usuario, contrasena_hash: 'Abcdefg1', correo: `debil_${id}@atlas-test.cl` },
        empresa: { nombre: `Debil ${id}`, direccion: 'x', telefono: '1', correo: `e_${id}@atlas-test.cl` },
      });
    expect(res.status).toBe(400);
    const intento = await login(nombre_usuario, 'Abcdefg1');
    expect(intento.status).toBe(401);
  });
});
