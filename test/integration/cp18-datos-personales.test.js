// CP-18 (integracion API): proteccion de datos personales y derechos del titular (Leyes 19.628 y 21.719).
// Es una verificacion tecnica; no certifica el cumplimiento legal.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, inject, it } from 'vitest';
import { FILES, api, authHeader, createCliente, createContrato, uid, validCliente } from '../helpers/api.js';

const fx = inject('fixtures');
const A = fx.adminA.token;
const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const REGISTRO = 'FRONTEND/src/pages/auth/Register.jsx';
const FORM_CLIENTE = 'FRONTEND/src/pages/clientes/ClienteForm.jsx';
const AVISO = /pol[ií]tica de privacidad|finalidad|datos personales|consentimiento/i;

/** Titular con datos reconocibles para buscarlos despues en vistas y registros. */
function titular() {
  const id = uid();
  return validCliente({ nombre: `Titular ${id}`, correo: `titular_${id}@atlas-test.cl`, telefono: '+56911223344', rut: '11.222.333-4' });
}

const ids = (body) => body.map((x) => x.id);

// Evidencia para la revision guiada de minimizacion: campos que piden los formularios
beforeAll(() => {
  const campos = (file) => [...read(file).matchAll(/label="([^"]+)"|htmlFor="([^"]+)"/g)].map((m) => m[1] || m[2]);
  const dir = path.join(root, 'test', 'reports', 'compliance');
  fs.mkdirSync(dir, { recursive: true });
  let md = '# Datos solicitados (revisión guiada de minimización)\n';
  for (const file of [REGISTRO, FORM_CLIENTE]) md += `\n## ${file}\n\n${[...new Set(campos(file))].map((c) => `- ${c}`).join('\n')}\n`;
  fs.writeFileSync(path.join(dir, 'inventario-datos.md'), md);
});

describe('CP-18 · Protección de datos personales y derechos del titular', () => {
  describe('minimización y finalidad', () => {
    it('crear un cliente solo exige nombre y correo', async () => {
      const id = uid();
      const res = await api().post('/clientes').set(authHeader(A)).send({ nombre: `Mínimo ${id}`, correo: `min_${id}@atlas-test.cl` });
      expect(res.status).toBe(201);
    });

    it('el formulario de registro informa la finalidad de los datos', () => {
      expect(AVISO.test(read(REGISTRO)), `${REGISTRO} no tiene aviso de privacidad`).toBe(true);
    });

    it('el formulario de clientes informa la finalidad de los datos (incluidos los bancarios)', () => {
      expect(AVISO.test(read(FORM_CLIENTE)), `${FORM_CLIENTE} no tiene aviso de privacidad`).toBe(true);
    });
  });

  describe('rectificación', () => {
    it('los datos modificados se ven en detalle, listado, búsqueda y contratos', async () => {
      const original = titular();
      const cliente = (await createCliente(A, original)).body;
      const contrato = (await createContrato(A, cliente.id)).body;
      const nombre = `Rectificado ${uid()}`;

      const put = await api().put(`/clientes/${cliente.id}`).set(authHeader(A)).send({ ...original, nombre });
      expect(put.status).toBe(200);

      const detalle = await api().get(`/clientes/${cliente.id}`).set(authHeader(A));
      expect(detalle.body.nombre).toBe(nombre);
      const listado = await api().get('/clientes').set(authHeader(A));
      expect(listado.body.find((c) => c.id === cliente.id)?.nombre).toBe(nombre);
      const busqueda = await api().get('/clientes/search').query({ name: nombre }).set(authHeader(A));
      expect(ids(busqueda.body)).toContain(cliente.id);
      const contratos = await api().get('/contratos').set(authHeader(A));
      expect(contratos.body.find((c) => c.id === contrato.id)?.cliente_nombre).toBe(nombre);
    });
  });

  describe('supresión', () => {
    it('eliminar un cliente con contratos no produce un error interno', async () => {
      const cliente = (await createCliente(A, titular())).body;
      await createContrato(A, cliente.id, {}, FILES.pdf);
      const res = await api().delete(`/clientes/${cliente.id}`).set(authHeader(A));
      expect(res.status, JSON.stringify(res.body)).toBeLessThan(500);
    });

    it('tras eliminar contratos y cliente, los datos no son accesibles desde la aplicación', async () => {
      const cliente = (await createCliente(A, titular())).body;
      const contrato = (await createContrato(A, cliente.id, {}, FILES.pdf)).body;

      expect((await api().delete(`/contratos/${contrato.id}`).set(authHeader(A))).status).toBe(200);
      expect((await api().delete(`/clientes/${cliente.id}`).set(authHeader(A))).status).toBe(200);

      expect((await api().get(`/clientes/${cliente.id}`).set(authHeader(A))).status).toBe(404);
      expect((await api().get(`/contratos/${contrato.id}`).set(authHeader(A))).status).toBe(404);
      expect((await api().get(`/contratos/${contrato.id}/file`).set(authHeader(A))).status).toBe(404);
      expect(ids((await api().get('/clientes').set(authHeader(A))).body)).not.toContain(cliente.id);
      expect(ids((await api().get('/contratos').set(authHeader(A))).body)).not.toContain(contrato.id);
      const busqueda = await api().get('/clientes/search').query({ name: cliente.nombre }).set(authHeader(A));
      expect(ids(busqueda.body)).not.toContain(cliente.id);
    });
  });

  describe('registros y conservación', () => {
    it('la auditoría no guarda datos personales del titular', async () => {
      const datos = titular();
      const cliente = (await createCliente(A, datos)).body;
      await api().put(`/clientes/${cliente.id}`).set(authHeader(A)).send(datos);
      await api().delete(`/clientes/${cliente.id}`).set(authHeader(A));

      const log = await api().get('/auditoria').set(authHeader(A));
      expect(log.status).toBe(200);
      const texto = JSON.stringify(log.body);
      for (const dato of [datos.nombre, datos.correo, datos.telefono, datos.rut]) expect(texto).not.toContain(dato);
    });

    it('existe un plazo de conservación definido', () => {
      const docs = ['README.md', 'BACKEND/README.md', REGISTRO, FORM_CLIENTE];
      const dir = path.join(root, 'docs');
      if (fs.existsSync(dir)) docs.push(...fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.md')).map((f) => `docs/${f}`));
      const definido = docs.some((f) => fs.existsSync(path.join(root, f)) && /plazo de (conservaci[oó]n|retenci[oó]n)|pol[ií]tica de (conservaci[oó]n|retenci[oó]n)/i.test(read(f)));
      expect(definido, 'ningún documento del producto define cuánto se conservan los datos').toBe(true);
    });
  });
});
