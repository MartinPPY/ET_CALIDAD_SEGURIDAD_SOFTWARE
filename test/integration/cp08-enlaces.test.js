// CP-08 (integracion API): enlace para compartir el documento y control de acceso
// Endpoint esperado (la API actual no lo implementa): POST /contratos/:id/compartir → { url | enlace | token }
import { beforeAll, describe, expect, inject, it } from 'vitest';
import { FILES, api, authHeader, createCliente, createContrato } from '../helpers/api.js';

const fx = inject('fixtures');
let contratoId;
let enlace;

const extraerEnlace = (body) => body?.url || body?.enlace || body?.link || body?.token;
const rutaDe = (e) => (String(e).startsWith('http') ? new URL(e).pathname : String(e));

beforeAll(async () => {
  const clienteId = (await createCliente(fx.adminA.token)).body.id;
  contratoId = (await createContrato(fx.adminA.token, clienteId, {}, FILES.pdf)).body.id;
});

describe('CP-08 · Enlace para compartir el documento y control de acceso', () => {
  it('admin_a genera el enlace del documento del contrato', async () => {
    const res = await api().post(`/contratos/${contratoId}/compartir`).set(authHeader(fx.adminA.token));
    expect(res.status).toBeLessThan(300);
    enlace = extraerEnlace(res.body);
    expect(enlace, 'la respuesta debe incluir el enlace').toBeTruthy();
  });

  it('el enlace válido permite acceder solo al documento indicado', async () => {
    expect(enlace).toBeTruthy();
    const res = await api().get(rutaDe(enlace));
    expect(res.status).toBe(200);
  });

  it('un identificador alterado o inexistente → 403/404 sin revelar información', async () => {
    expect(enlace).toBeTruthy();
    const alterado = rutaDe(enlace).slice(0, -2) + 'zz';
    const res = await api().get(alterado);
    expect([403, 404]).toContain(res.status);
    expect(JSON.stringify(res.body)).not.toMatch(/contrato|empresa|cliente/i);
  });

  it('un administrador de la empresa B no accede al documento de la empresa A', async () => {
    expect(enlace).toBeTruthy();
    const res = await api().get(`/contratos/${contratoId}/file`).set(authHeader(fx.adminB.token));
    expect([401, 403, 404]).toContain(res.status);
  });

  it('el identificador del enlace no es secuencial ni adivinable', async () => {
    expect(enlace).toBeTruthy();
    expect(String(enlace)).not.toMatch(new RegExp(`/${contratoId}(/|$)`));
    expect(String(enlace).length).toBeGreaterThanOrEqual(24);
  });

  it('editor_a no puede generar enlaces → 403', async () => {
    const res = await api().post(`/contratos/${contratoId}/compartir`).set(authHeader(fx.editorA.token));
    expect(res.status).toBe(403);
  });
});
