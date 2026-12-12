// CP-09 (integracion API + BD): registro de auditoria de acciones criticas
import { beforeAll, describe, expect, it } from 'vitest';
import {
  FILES, ROL_EDITOR, STRONG_PASSWORD, api, authHeader, createAdminSession, createCliente,
  createContrato, createEditorSession, uid,
} from '../helpers/api.js';

let admin;
let editor;
let clienteId;

const registrosDe = async (usuario) => {
  const res = await api().get('/auditoria').set(authHeader(admin.token));
  return res.body.filter((r) => r.usuario_id === usuario);
};

beforeAll(async () => {
  // Empresa dedicada para que otras pruebas en paralelo no alteren el conteo
  admin = await createAdminSession('cp09');
  editor = await createEditorSession(admin.token, 'cp09ed');
  clienteId = (await createCliente(admin.token)).body.id;
});

describe('CP-09 · Registro de auditoría de acciones críticas', () => {
  it('cada acción exitosa del administrador genera un registro (usuario, acción, fecha)', async () => {
    const antes = (await registrosDe(admin.nombre_usuario)).length;

    const cli = await createCliente(admin.token); // 1. crear cliente
    await api().put(`/clientes/${cli.body.id}`).set(authHeader(admin.token)).send({ nombre: `Editado ${uid()}`, correo: `e_${uid()}@atlas-test.cl` }); // 2. editar
    await api().delete(`/clientes/${cli.body.id}`).set(authHeader(admin.token)); // 3. eliminar
    const contrato = await createContrato(admin.token, clienteId, {}, FILES.pdf); // 4. crear contrato (5. con documento)
    await api().get(`/contratos/${contrato.body.id}/file`).set(authHeader(admin.token)); // 6. descargar documento
    const id = uid();
    await api().post('/empresa-usuarios').set(authHeader(admin.token)).send({ // 7. crear usuario
      nombre_usuario: `u_${id}`, contrasena_hash: STRONG_PASSWORD, correo: `u_${id}@atlas-test.cl`, rol_id: ROL_EDITOR,
    });

    const registros = await registrosDe(admin.nombre_usuario);
    const nuevos = registros.length - antes;
    const acciones = ['crear cliente', 'editar cliente', 'eliminar cliente', 'crear contrato', 'subir documento', 'descargar documento', 'crear usuario'];
    expect(nuevos, `se ejecutaron ${acciones.length} acciones críticas`).toBeGreaterThanOrEqual(acciones.length);
    for (const r of registros.slice(0, nuevos)) {
      expect(r.usuario_id).toBeTruthy();
      expect(r.accion).toBeTruthy();
      expect(r.created_at ?? r.fecha).toBeTruthy();
    }
  });

  it('el intento rechazado del editor (eliminar cliente) no modifica datos', async () => {
    const res = await api().delete(`/clientes/${clienteId}`).set(authHeader(editor.token));
    expect(res.status).toBe(403);
    const sigue = await api().get(`/clientes/${clienteId}`).set(authHeader(admin.token));
    expect(sigue.status).toBe(200);
  });

  it('los registros no contienen contraseñas, tokens ni contenido de documentos', async () => {
    const todos = JSON.stringify(await registrosDe(admin.nombre_usuario));
    expect(todos).not.toContain(STRONG_PASSWORD);
    expect(todos).not.toContain(admin.token);
    expect(todos).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}/);
    expect(todos).not.toContain('%PDF');
  });
});
