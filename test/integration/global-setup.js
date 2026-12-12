import { createAdminSession, createEditorSession } from '../helpers/api.js';

/**
 * Crea una sola vez los perfiles usados por las pruebas de integracion:
 *  - Empresa A: admin_a y editor_a
 *  - Empresa B: admin_b
 * (cada login del backend tarda ~4 s por latencia simulada)
 */
export default async function setup({ provide }) {
  const [a, b] = await Promise.all([createAdminSession('admin_a'), createAdminSession('admin_b')]);
  const editorA = await createEditorSession(a.token, 'editor_a');
  provide('fixtures', {
    adminA: { token: a.token, empresaId: a.empresaId, nombre_usuario: a.nombre_usuario },
    editorA: { token: editorA.token, nombre_usuario: editorA.nombre_usuario },
    adminB: { token: b.token, empresaId: b.empresaId, nombre_usuario: b.nombre_usuario },
  });
}
