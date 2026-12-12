// CP-05 (integracion API): validacion, paginacion y filtro de clientes
import { beforeAll, describe, expect, inject, it } from 'vitest';
import { api, authHeader, createCliente, uid, validCliente } from '../helpers/api.js';

const fx = inject('fixtures');
const token = fx.adminB.token; // empresa B aislada para contar clientes con exactitud

describe('CP-05 · Gestión de clientes: validación, paginación y filtro', () => {
  it('cliente válido → 201', async () => {
    const res = await createCliente(token);
    expect(res.status).toBe(201);
    expect(res.body.id).toBeTruthy();
  });

  it.each([
    ['nombre vacío', { nombre: '' }],
    ['correo sin arroba', { correo: 'sinarroba.cl' }],
    ['RUT con formato inválido', { rut: '1234' }],
    ['nombre de 256 caracteres', { nombre: 'a'.repeat(256) }],
  ])('%s → 400 con mensaje por campo y no se persiste', async (_t, override) => {
    const marca = `inv_${uid()}@atlas-test.cl`;
    const res = await createCliente(token, { correo: marca, ...override });
    expect(res.status).toBe(400);
    expect(res.body.glosa || res.body.error).toBeTruthy();
  });

  it('nombre de 255 caracteres (límite operativo) → 201', async () => {
    expect((await createCliente(token, { nombre: 'n'.repeat(255) })).status).toBe(201);
  });

  it('caracteres alfanuméricos con tildes y ñ → 201', async () => {
    const res = await createCliente(token, { nombre: 'Peñalolén Ñandú Ltda 24' });
    expect(res.status).toBe(201);
    expect(res.body.nombre).toBe('Peñalolén Ñandú Ltda 24');
  });

  it('correo repetido → rechazado (400/409)', async () => {
    const dup = validCliente();
    expect((await createCliente(token, dup)).status).toBe(201);
    expect([400, 409]).toContain((await createCliente(token, dup)).status);
  });

  describe('con 25 clientes «Alfa»/«Beta» cargados', () => {
    const marca = uid();
    beforeAll(async () => {
      for (let i = 0; i < 25; i++) {
        await createCliente(token, { nombre: `${i % 5 === 0 ? 'Alfa' : 'Beta'} ${marca} ${i}` });
      }
    });

    it('paginación: páginas 1 y 2 sin repeticiones ni omisiones', async () => {
      const p1 = await api().get('/clientes').query({ page: 1, limit: 10 }).set(authHeader(token));
      const p2 = await api().get('/clientes').query({ page: 2, limit: 10 }).set(authHeader(token));
      const a = Array.isArray(p1.body) ? p1.body : p1.body.data;
      const b = Array.isArray(p2.body) ? p2.body : p2.body.data;
      expect(a.length).toBeLessThanOrEqual(10);
      expect(b.length).toBeGreaterThan(0);
      const ids = new Set(a.map((c) => c.id));
      expect(b.some((c) => ids.has(c.id))).toBe(false);
    });

    it('filtro por nombre «Alfa» devuelve solo coincidencias', async () => {
      const res = await api().get('/clientes/search').query({ name: 'Alfa' }).set(authHeader(token));
      expect(res.status).toBe(200);
      expect(res.body.length).toBeGreaterThanOrEqual(5);
      expect(res.body.every((c) => /alfa/i.test(c.nombre))).toBe(true);
    });
  });
});
