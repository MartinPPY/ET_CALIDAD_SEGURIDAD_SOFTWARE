// CP-06 (integracion API): contratos, asociacion a un cliente y estado segun fechas
import { beforeAll, describe, expect, inject, it } from 'vitest';
import { api, authHeader, createCliente, createContrato, isoDay } from '../helpers/api.js';

const fx = inject('fixtures');
const token = fx.adminA.token;
let clienteId;
let otroClienteId;

beforeAll(async () => {
  clienteId = (await createCliente(token)).body.id;
  otroClienteId = (await createCliente(token)).body.id;
});

describe('CP-06 · Contratos: creación, asociación y estado según fechas', () => {
  // Umbral de «vence»: 30 días (mismo criterio que GET /contratos/estados). Se contrasta con la ERS.
  it.each([
    ['(a) término = hoy + 180 días → activo', 180, 'activo'],
    ['(b) término = hoy + 7 días → vence', 7, 'vence'],
    ['(c) término = hoy − 1 día → expirado', -1, 'expirado'],
  ])('%s', async (_t, offset, estado) => {
    const created = await createContrato(token, clienteId, { fecha_inicio: isoDay(-30), fecha_fin: isoDay(offset) });
    expect(created.status).toBe(201);
    const res = await api().get(`/contratos/${created.body.id}`).set(authHeader(token));
    expect(res.status).toBe(200);
    expect(res.body.estado).toBe(estado);
  });

  it('(d) fecha de término anterior a la de inicio → rechazado', async () => {
    const res = await createContrato(token, clienteId, { fecha_inicio: isoDay(-1), fecha_fin: isoDay(-10) });
    expect(res.status).toBe(400);
  });

  it('(e) asociar el mismo contrato a un segundo cliente → rechazo o sin segunda asociación', async () => {
    const created = await createContrato(token, clienteId);
    expect(created.status).toBe(201);
    await api()
      .put(`/contratos/${created.body.id}`)
      .set(authHeader(token))
      .field('cliente_id', String(otroClienteId))
      .field('titulo', 'x')
      .field('fecha_inicio', isoDay(-30))
      .field('fecha_fin', isoDay(180));
    const after = await api().get(`/contratos/${created.body.id}`).set(authHeader(token));
    expect(Number(after.body.cliente_id), 'un contrato pertenece a un solo cliente (RB-3)').toBe(clienteId);
  });
});
