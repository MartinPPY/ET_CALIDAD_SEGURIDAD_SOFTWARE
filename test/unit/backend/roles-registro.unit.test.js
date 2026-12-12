// CP-03 y CP-04 (unitario, backend): registro, rol por defecto, politica de contrasenas, permisos
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { bearer, mountRouter, query, signToken } from '../../helpers/backend-unit.js';

const empresas = mountRouter('empresas.js', '/empresas');
const empresaUsuarios = mountRouter('empresa_usuarios.js', '/empresa-usuarios');
const usuarios = mountRouter('users.js', '/usuarios');
const clients = mountRouter('clients.js', '/clientes');

beforeEach(() => query.mockReset());

const registro = (password = 'Atl@s-Segura#2026', correo = 'nuevo@atlas.cl') => ({
  usuario: { nombre_usuario: 'nuevo', contrasena_hash: password, correo },
  empresa: { nombre: 'Mi Empresa', direccion: 'Calle 1', telefono: '+56911111111', correo: 'emp@atlas.cl' },
});

describe('CP-03 · Registro de usuario, creación de empresa y rol por defecto', () => {
  it('(a) registro válido → 201 y el usuario queda con rol administrador (1) en empresa_usuarios', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ id: 10, nombre_usuario: 'nuevo' }] })
      .mockResolvedValueOnce({ rows: [{ id: 20, nombre: 'Mi Empresa' }] })
      .mockResolvedValueOnce({ rows: [{ id: 1 }] });
    const res = await request(empresas).post('/empresas').send(registro());
    expect(res.status).toBe(201);
    const linkCall = query.mock.calls.find(([sql]) => /INSERT INTO empresa_usuarios/.test(sql));
    expect(linkCall[1]).toEqual([20, 10, 1]);
  });

  it('(b) correo ya registrado → rechazo con mensaje de correo duplicado (409/400)', async () => {
    query.mockRejectedValueOnce(Object.assign(new Error('duplicate key value violates unique constraint'), { code: '23505' }));
    const res = await request(empresas).post('/empresas').send(registro());
    expect([400, 409]).toContain(res.status);
    expect(JSON.stringify(res.body).toLowerCase()).toMatch(/correo|registrad/);
  });

  it('(c) contraseña de 8 caracteres sin símbolo → rechazada y NO se inserta el usuario', async () => {
    query.mockResolvedValue({ rows: [{ id: 1 }] });
    const res = await request(empresas).post('/empresas').send(registro('Abcdefg1'));
    expect(res.status).toBe(400);
    const inserted = query.mock.calls.some(([sql]) => /INSERT INTO usuarios/.test(sql));
    expect(inserted).toBe(false);
  });

  it('(c) POST /usuarios aplica la misma política de contraseñas', async () => {
    query.mockResolvedValue({ rows: [{ id: 1 }] });
    const res = await request(usuarios)
      .post('/usuarios')
      .send({ nombre_usuario: 'u', contrasena_hash: 'abc12345', correo: 'u@atlas.cl' });
    expect(res.status).toBe(400);
  });
});

describe('CP-04 · Permisos por rol (backend)', () => {
  it('sin token → 401 al crear un cliente y no escribe en BD', async () => {
    const res = await request(clients).post('/clientes').send({ nombre: 'X' });
    expect(res.status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });

  it('sin token → 401 al crear un usuario de empresa', async () => {
    const res = await request(empresaUsuarios).post('/empresa-usuarios').send({ usuario_id: 1, rol_id: 2 });
    expect(res.status).toBe(401);
  });

  it('editor (rol 2) intenta crear un cliente → 403 y sin escritura', async () => {
    query.mockResolvedValue({ rows: [{ rol_id: 2, nombre: 'rol' }] });
    const editor = signToken({ nombreUsuario: 'editor_a', rolId: 2, rol: 'editor' });
    const res = await request(clients).post('/clientes').set(bearer(editor)).send({ nombre: 'X', correo: 'x@x.cl' });
    expect(res.status).toBe(403);
    expect(query.mock.calls.some(([sql]) => /INSERT INTO clientes/.test(sql))).toBe(false);
  });

  it('editor intenta eliminar un cliente → 403', async () => {
    query.mockResolvedValue({ rows: [{ id: 1 }] });
    const editor = signToken({ nombreUsuario: 'editor_a', rolId: 2, rol: 'editor' });
    const res = await request(clients).delete('/clientes/1').set(bearer(editor));
    expect(res.status).toBe(403);
    expect(query.mock.calls.some(([sql]) => /DELETE|UPDATE clientes/i.test(sql))).toBe(false);
  });

  it('administrador crea usuario en la empresa → 201 y vincula rol', async () => {
    query.mockResolvedValue({ rows: [{ id: 5 }] });
    const res = await request(empresaUsuarios)
      .post('/empresa-usuarios')
      .set(bearer(signToken()))
      .send({ usuario_id: 12, rol_id: 2 });
    expect(res.status).toBe(201);
  });
});
