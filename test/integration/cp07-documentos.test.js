// CP-07 (integracion API): adjuntar y almacenar documentos del contrato
import { beforeAll, describe, expect, inject, it } from 'vitest';
import { FILES, api, authHeader, createCliente, createContrato } from '../helpers/api.js';

const fx = inject('fixtures');
const token = fx.adminA.token;
let clienteId;

beforeAll(async () => {
  clienteId = (await createCliente(token)).body.id;
});

const rechazado = (res) => {
  expect(res.status).toBeGreaterThanOrEqual(400);
  expect(res.status).toBeLessThan(500);
  expect(res.body.glosa || res.body.error || res.body.message).toBeTruthy();
};

describe('CP-07 · Adjuntar y almacenar documentos del contrato', () => {
  it.each(Object.entries(FILES))('formato permitido %s (1 MB) → aceptado y almacenado', async (_k, file) => {
    const data = Buffer.concat([file.data, Buffer.alloc(1024 * 1024 - file.data.length, 0)]);
    const created = await createContrato(token, clienteId, {}, { ...file, data });
    expect(created.status).toBe(201);
    const download = await api().get(`/contratos/${created.body.id}/file`).set(authHeader(token));
    expect(download.status).toBe(200);
    expect(download.body.length ?? download.text.length).toBeGreaterThan(0);
  });

  it('ejecutable (.exe) renombrado como .pdf → rechazado con mensaje claro', async () => {
    const res = await createContrato(token, clienteId, {}, {
      name: 'factura.pdf',
      type: 'application/x-msdownload',
      data: Buffer.from('MZ\x90\x00\x03\x00\x00\x00 programa ejecutable'),
    });
    rechazado(res);
  });

  it('archivo de 25 MB (supera el máximo de 10 MB) → rechazado', async () => {
    const res = await createContrato(token, clienteId, {}, { ...FILES.pdf, data: Buffer.alloc(25 * 1024 * 1024, 0x25) });
    expect([400, 413]).toContain(res.status);
  });

  it('nombre de archivo con secuencias de ruta (../) → rechazado', async () => {
    const res = await createContrato(token, clienteId, {}, { ...FILES.pdf, name: '../../evil.pdf' });
    rechazado(res);
  });

  it('segundo documento sobre el mismo contrato → se registra el comportamiento (reemplazo o rechazo)', async () => {
    const created = await createContrato(token, clienteId, {}, FILES.pdf);
    const second = await api()
      .put(`/contratos/${created.body.id}`)
      .set(authHeader(token))
      .field('cliente_id', String(clienteId))
      .field('titulo', 'Con segundo documento')
      .field('fecha_inicio', '2026-01-01')
      .field('fecha_fin', '2027-01-01')
      .attach('file', FILES.pdf.data, { filename: 'segundo.pdf', contentType: 'application/pdf' });
    console.info(`[CP-07] segundo documento → HTTP ${second.status}`);
    // La ERS indica un documento por contrato: reemplazo (200) o rechazo (409/400)
    expect([200, 400, 409]).toContain(second.status);
  });
});
