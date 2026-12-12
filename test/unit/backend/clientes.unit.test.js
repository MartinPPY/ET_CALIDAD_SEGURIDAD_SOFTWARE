// CP-05 (unitario, backend): validacion de clientes, correo repetido, filtro por nombre
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { bearer, mountRouter, query, signToken } from '../../helpers/backend-unit.js';

const app = mountRouter('clients.js', '/clientes');
const token = signToken();

const cliente = (o = {}) => ({
  nombre: 'Cliente Alfa',
  correo: 'alfa@atlas.cl',
  telefono: '+56987654321',
  direccion: 'Calle 1',
  rut: '12.345.678-5',
  ...o,
});
const post = (body) => request(app).post('/clientes').set(bearer(token)).send(body);
const insertedClient = () => query.mock.calls.some(([sql]) => /INSERT INTO clientes/.test(sql));

beforeEach(() => {
  query.mockReset();
  query.mockResolvedValue({ rows: [{ id: 1 }] });
});

describe('CP-05 · Gestión de clientes: validación', () => {
  it('cliente válido → 201', async () => {
    const res = await post(cliente());
    expect(res.status).toBe(201);
  });

  it.each([
    ['nombre vacío', { nombre: '' }],
    ['correo sin arroba', { correo: 'sinarroba.cl' }],
    ['RUT con formato inválido', { rut: '1234' }],
    ['nombre de 256 caracteres', { nombre: 'a'.repeat(256) }],
  ])('%s → 400 con mensaje por campo y NO persiste', async (_t, override) => {
    const res = await post(cliente(override));
    expect(res.status).toBe(400);
    expect(res.body.glosa || res.body.error).toBeTruthy();
    expect(insertedClient()).toBe(false);
  });

  it('nombre de 255 caracteres (límite operativo) → 201', async () => {
    expect((await post(cliente({ nombre: 'a'.repeat(255) }))).status).toBe(201);
  });

  it('caracteres alfanuméricos con tildes y ñ → 201', async () => {
    expect((await post(cliente({ nombre: 'Peñalolén Ñandú 24 S.A.' }))).status).toBe(201);
  });

  it('correo repetido (violación de unicidad) → rechazo 400/409, no 500', async () => {
    query.mockRejectedValueOnce(Object.assign(new Error('duplicate key'), { code: '23505' }));
    const res = await post(cliente());
    expect([400, 409]).toContain(res.status);
  });
});

describe('CP-05 · Filtro y paginación', () => {
  it('filtro por nombre «Alfa» → consulta ILIKE acotada a la empresa del token', async () => {
    query.mockResolvedValueOnce({ rows: [{ id: 1, nombre: 'Alfa SpA' }] });
    const res = await request(app).get('/clientes/search?name=Alfa').set(bearer(token));
    expect(res.status).toBe(200);
    const [sql, params] = query.mock.calls[0];
    expect(sql).toMatch(/ILIKE/);
    expect(params).toEqual(['%Alfa%', 7]);
  });

  it('listado admite paginación (page/limit) y devuelve un subconjunto', async () => {
    const rows = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, nombre: `C${i}` }));
    query.mockResolvedValue({ rows });
    const res = await request(app).get('/clientes?page=1&limit=10').set(bearer(token));
    expect(res.status).toBe(200);
    const items = Array.isArray(res.body) ? res.body : res.body.data;
    expect(items.length).toBeLessThanOrEqual(10);
  });
});
