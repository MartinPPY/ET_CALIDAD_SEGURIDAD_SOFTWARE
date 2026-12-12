// CP-04 (integracion API): tabla de decision 3 perfiles x 7 operaciones = 21 combinaciones
import { describe, expect, inject, it } from 'vitest';
import { ROL_EDITOR, STRONG_PASSWORD, api, authHeader, createCliente, uid } from '../helpers/api.js';

const fx = inject('fixtures');

async function nuevoCliente() {
  return (await createCliente(fx.adminA.token)).body.id;
}
async function nuevoUsuarioEmpresa() {
  const id = uid();
  const res = await api()
    .post('/empresa-usuarios')
    .set(authHeader(fx.adminA.token))
    .send({ nombre_usuario: `tmp_${id}`, contrasena_hash: STRONG_PASSWORD, correo: `tmp_${id}@atlas-test.cl`, rol_id: ROL_EDITOR });
  return res.body.id;
}

// [nombre, ejecutar(token) → respuesta]
const operaciones = [
  ['crear cliente', async (t) => api().post('/clientes').set(authHeader(t)).send({ nombre: `C ${uid()}`, correo: `c_${uid()}@atlas-test.cl`, telefono: '1', direccion: 'x' })],
  ['editar cliente', async (t) => { const id = await nuevoCliente(); return api().put(`/clientes/${id}`).set(authHeader(t)).send({ nombre: `Editado ${uid()}`, correo: `e_${uid()}@atlas-test.cl` }); }],
  ['eliminar cliente', async (t) => { const id = await nuevoCliente(); return api().delete(`/clientes/${id}`).set(authHeader(t)); }],
  ['crear usuario de empresa', async (t) => { const id = uid(); return api().post('/empresa-usuarios').set(authHeader(t)).send({ nombre_usuario: `n_${id}`, contrasena_hash: STRONG_PASSWORD, correo: `n_${id}@atlas-test.cl`, rol_id: ROL_EDITOR }); }],
  ['modificar usuario de empresa', async (t) => { const id = await nuevoUsuarioEmpresa(); return api().put(`/empresa-usuarios/${id}`).set(authHeader(t)).send({ empresa_id: fx.adminA.empresaId, usuario_id: 1, rol_id: ROL_EDITOR }); }],
  ['eliminar usuario de empresa', async (t) => { const id = await nuevoUsuarioEmpresa(); return api().delete(`/empresa-usuarios/${id}`).set(authHeader(t)); }],
];
const lectura = ['listar clientes', async (t) => api().get('/clientes').set(authHeader(t))];

describe('CP-04 · Permisos por rol: administrador, editor y visitante', () => {
  describe('admin_a: operaciones permitidas (2xx)', () => {
    it.each([...operaciones, lectura])('%s', async (_n, run) => {
      const res = await run(fx.adminA.token);
      expect(res.status).toBeGreaterThanOrEqual(200);
      expect(res.status).toBeLessThan(300);
    });
  });

  describe('editor_a: lectura permitida, escrituras rechazadas con 403', () => {
    it(lectura[0], async () => {
      expect((await lectura[1](fx.editorA.token)).status).toBe(200);
    });
    it.each(operaciones)('%s → 403', async (_n, run) => {
      expect((await run(fx.editorA.token)).status).toBe(403);
    });
    it('ningún cambio en la BD originado por el editor (no se crean clientes)', async () => {
      const nombre = `Editor ${uid()}`;
      await api().post('/clientes').set(authHeader(fx.editorA.token)).send({ nombre, correo: `${uid()}@atlas-test.cl` });
      const lista = await api().get('/clientes/search').query({ name: nombre }).set(authHeader(fx.adminA.token));
      expect(lista.body).toHaveLength(0);
    });
  });

  describe('sin token: 401 en todas las operaciones', () => {
    it.each([...operaciones, lectura])('%s → 401', async (_n, run) => {
      expect((await run(undefined)).status).toBe(401);
    });
  });
});
