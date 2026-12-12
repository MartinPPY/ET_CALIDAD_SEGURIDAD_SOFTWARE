// CP-11 (integracion API): inyeccion SQL y XSS en los campos de entrada (OWASP A03)
import { beforeAll, describe, expect, inject, it } from 'vitest';
import { api, authHeader, createCliente, createContrato, uid } from '../helpers/api.js';

const fx = inject('fixtures');
const token = fx.adminA.token;
const ORIGEN_NO_AUTORIZADO = 'http://origen-no-autorizado.example';

const PAYLOADS = [
  "' OR '1'='1' --",
  "'; DROP TABLE clientes; --",
  '<script>alert(1)</script>',
  '<img src=x onerror=alert(1)>',
];

const ERROR_INTERNO = /syntax error|invalid input syntax|violates|duplicate key|relation "|column "|SQLSTATE|postgres|out of range/i;

const sinDetallesInternos = (res) => expect(JSON.stringify(res.body)).not.toMatch(ERROR_INTERNO);

let testigo;

beforeAll(async () => {
  testigo = (await createCliente(token)).body;
});

describe('CP-11 · Inyección SQL y XSS en los campos de entrada', () => {
  it.each(PAYLOADS)('login con %s → rechazado, sin token ni detalles internos', async (payload) => {
    const res = await api().post('/autenticacion/login').send({ nombre_usuario: payload, password: payload });
    expect([400, 401]).toContain(res.status);
    expect(res.body.token).toBeUndefined();
    sinDetallesInternos(res);
  });

  it.each(PAYLOADS)('cliente con nombre %s → rechazado o almacenado como texto literal', async (payload) => {
    const res = await createCliente(token, { nombre: payload });
    expect(res.status).toBeLessThan(500);
    sinDetallesInternos(res);
    if (res.status === 201) {
      const guardado = await api().get(`/clientes/${res.body.id}`).set(authHeader(token));
      expect(guardado.body.nombre).toBe(payload);
      expect(guardado.headers['content-type']).toMatch(/application\/json/);
    }
  });

  it.each(PAYLOADS)('contrato con título %s → rechazado o almacenado como texto literal', async (payload) => {
    const res = await createContrato(token, testigo.id, { titulo: payload, descripcion: payload });
    expect(res.status).toBeLessThan(500);
    sinDetallesInternos(res);
    if (res.status === 201) expect(res.body.titulo).toBe(payload);
  });

  it.each(PAYLOADS)('búsqueda de clientes con %s → solo coincidencias literales', async (payload) => {
    const res = await api().get('/clientes/search').query({ name: payload }).set(authHeader(token));
    expect(res.status).toBe(200);
    expect(res.body.every((c) => c.nombre.includes(payload))).toBe(true);
  });

  it.each(["1 OR 1=1", "1'; DROP TABLE clientes; --"])(
    'identificador malicioso %s → error genérico',
    async (id) => {
      const res = await api().get(`/clientes/${encodeURIComponent(id)}`).set(authHeader(token));
      expect(res.status).toBeLessThan(500);
      sinDetallesInternos(res);
    },
  );

  it('las tablas quedan intactas tras las cargas maliciosas', async () => {
    const res = await api().get(`/clientes/${testigo.id}`).set(authHeader(token));
    expect(res.status).toBe(200);
    expect(res.body.nombre).toBe(testigo.nombre);
  });

  it('escritura desde un origen no autorizado → no habilitada por CORS', async () => {
    const res = await api()
      .options('/clientes')
      .set('Origin', ORIGEN_NO_AUTORIZADO)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'authorization,content-type');
    expect(['*', ORIGEN_NO_AUTORIZADO]).not.toContain(res.headers['access-control-allow-origin']);
  });

  it('el token enviado por cookie no es aceptado', async () => {
    const res = await api()
      .post('/clientes')
      .set('Cookie', `token=${token}`)
      .send({ nombre: `Cookie ${uid()}`, correo: `${uid()}@atlas-test.cl` });
    expect(res.status).toBe(401);
  });
});
