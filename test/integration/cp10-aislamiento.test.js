// CP-10 (integracion API): aislamiento de datos entre empresas (RB-2, OWASP A01)
// admin_a (empresa A) intenta acceder a los recursos de la empresa B.
import { beforeAll, describe, expect, inject, it } from 'vitest';
import {
  FILES,
  api,
  authHeader,
  createCliente,
  createContrato,
  createEditorSession,
  isoDay,
  uid,
} from '../helpers/api.js';

const fx = inject('fixtures');
const A = fx.adminA.token;
const B = fx.adminB.token;

const rechazado = (res) => expect([403, 404], `HTTP ${res.status}`).toContain(res.status);

async function clienteDeB() {
  return (await createCliente(B)).body;
}

async function contratoDeB() {
  const cliente = await clienteDeB();
  const contrato = (await createContrato(B, cliente.id, {}, FILES.pdf)).body;
  return { cliente, contrato };
}

/** Usuario de la empresa B: { usuarioId, vinculoId, nombre_usuario, correo }. */
async function usuarioDeB() {
  const editor = await createEditorSession(B, 'editor_b');
  const lista = await api().get('/empresa-usuarios').set(authHeader(B));
  const usuario = lista.body.find((u) => u.nombre_usuario === editor.nombre_usuario);
  return {
    usuarioId: usuario.id,
    vinculoId: editor.empresaUsuarioId,
    nombre_usuario: editor.nombre_usuario,
    correo: usuario.correo,
  };
}

let cliente;
let contrato;
let usuario;

beforeAll(async () => {
  ({ cliente, contrato } = await contratoDeB());
  usuario = await usuarioDeB();
});

describe('CP-10 · Aislamiento de datos entre empresas', () => {
  describe('clientes de B', () => {
    it('leer por identificador → 403/404', async () => {
      rechazado(await api().get(`/clientes/${cliente.id}`).set(authHeader(A)));
    });

    it('modificar → 403/404 y sin cambios', async () => {
      const victima = await clienteDeB();
      const res = await api()
        .put(`/clientes/${victima.id}`)
        .set(authHeader(A))
        .send({ nombre: 'Modificado por A', correo: `${uid()}@atlas-test.cl` });
      rechazado(res);
      const actual = await api().get(`/clientes/${victima.id}`).set(authHeader(B));
      expect(actual.body.nombre).toBe(victima.nombre);
    });

    it('eliminar → 403/404 y el cliente sigue existiendo', async () => {
      const victima = await clienteDeB();
      rechazado(await api().delete(`/clientes/${victima.id}`).set(authHeader(A)));
      expect((await api().get(`/clientes/${victima.id}`).set(authHeader(B))).status).toBe(200);
    });

    it('recorrer identificadores consecutivos no entrega datos de B', async () => {
      const ids = Array.from({ length: 11 }, (_, i) => Number(cliente.id) - 5 + i).filter((id) => id > 0);
      const respuestas = await Promise.all(ids.map((id) => api().get(`/clientes/${id}`).set(authHeader(A))));
      const ajenos = respuestas.filter((r) => r.status === 200 && Number(r.body.empresa_id) !== Number(fx.adminA.empresaId));
      expect(ajenos).toHaveLength(0);
    });
  });

  describe('contratos y documentos de B', () => {
    it('leer contrato por identificador → 403/404', async () => {
      rechazado(await api().get(`/contratos/${contrato.id}`).set(authHeader(A)));
    });

    it('descargar documento → 403/404', async () => {
      rechazado(await api().get(`/contratos/${contrato.id}/file`).set(authHeader(A)));
    });

    it('modificar contrato → 403/404 y sin cambios', async () => {
      const res = await api().put(`/contratos/${contrato.id}`).set(authHeader(A)).send({ titulo: 'Modificado por A' });
      rechazado(res);
      const actual = await api().get(`/contratos/${contrato.id}`).set(authHeader(B));
      expect(actual.body.titulo).toBe(contrato.titulo);
    });

    it('eliminar contrato → 403/404 y el contrato sigue existiendo', async () => {
      const victima = (await contratoDeB()).contrato;
      rechazado(await api().delete(`/contratos/${victima.id}`).set(authHeader(A)));
      expect((await api().get(`/contratos/${victima.id}`).set(authHeader(B))).status).toBe(200);
    });

    it('asociar un contrato a un cliente de B → 403/404', async () => {
      const res = await createContrato(A, cliente.id, { fecha_inicio: isoDay(-1), fecha_fin: isoDay(30) });
      rechazado(res);
    });
  });

  describe('usuarios de B', () => {
    it('leer usuario por identificador → 403/404', async () => {
      rechazado(await api().get(`/usuarios/${usuario.usuarioId}`).set(authHeader(A)));
    });

    it('leer vínculo empresa-usuario → 403/404', async () => {
      rechazado(await api().get(`/empresa-usuarios/${usuario.vinculoId}`).set(authHeader(A)));
    });

    it('modificar usuario → 403/404', async () => {
      const victima = await usuarioDeB();
      const res = await api()
        .put(`/usuarios/${victima.usuarioId}`)
        .set(authHeader(A))
        .send({ nombre_usuario: victima.nombre_usuario, contrasena_hash: 'Cambiada#Por-A2026', correo: victima.correo });
      rechazado(res);
    });

    it('eliminar vínculo empresa-usuario → 403/404 y el vínculo sigue existiendo', async () => {
      const victima = await usuarioDeB();
      rechazado(await api().delete(`/empresa-usuarios/${victima.vinculoId}`).set(authHeader(A)));
      const lista = await api().get('/empresa-usuarios').set(authHeader(B));
      expect(lista.body.map((u) => u.nombre_usuario)).toContain(victima.nombre_usuario);
    });
  });

  describe('listados de A sin datos de B (sin parámetro de empresa)', () => {
    it.each([
      ['/clientes', (filas) => filas.some((f) => f.id === cliente.id)],
      ['/clientes/search', (filas) => filas.some((f) => f.id === cliente.id)],
      ['/contratos', (filas) => filas.some((f) => f.id === contrato.id)],
      ['/contratos/estados', (filas) => filas.some((f) => f.id === contrato.id)],
      ['/usuarios', (filas) => filas.some((f) => f.nombre_usuario === usuario.nombre_usuario)],
      ['/empresa-usuarios', (filas) => filas.some((f) => f.nombre_usuario === usuario.nombre_usuario)],
      ['/empresas', (filas) => filas.some((f) => Number(f.id) === Number(fx.adminB.empresaId))],
      ['/auditoria', (filas) => filas.some((f) => f.usuario_id === fx.adminB.nombre_usuario)],
    ])('GET %s', async (ruta, contieneDatosDeB) => {
      const res = await api().get(ruta).set(authHeader(A));
      expect(res.status).toBe(200);
      expect(contieneDatosDeB(res.body), `${ruta} expone datos de la empresa B`).toBe(false);
    });
  });
});
