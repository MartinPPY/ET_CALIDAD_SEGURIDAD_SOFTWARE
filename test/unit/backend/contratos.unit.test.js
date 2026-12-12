// CP-06 y CP-07 (unitario, backend): estado de contratos, fechas y archivos adjuntos
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { bearer, mountRouter, query, signToken } from '../../helpers/backend-unit.js';

const app = mountRouter('contracts.js', '/contratos');
const token = signToken();
const day = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().split('T')[0];
};

beforeEach(() => {
  query.mockReset();
  query.mockResolvedValue({ rows: [{ id: 1, cliente_id: 1 }] });
});

const crear = (fields = {}, file = null) => {
  const r = request(app)
    .post('/contratos')
    .set(bearer(token))
    .field('cliente_id', '1')
    .field('titulo', fields.titulo ?? 'Contrato')
    .field('fecha_inicio', fields.fecha_inicio ?? day(-30))
    .field('fecha_fin', fields.fecha_fin ?? day(180));
  if (file) r.attach('file', file.data, { filename: file.name, contentType: file.type });
  return r;
};
const inserted = (table) => query.mock.calls.some(([sql]) => new RegExp(`INSERT INTO ${table}`).test(sql));

describe('CP-06 · Contratos: estado según fechas', () => {
  it('/contratos/estados clasifica «por_vencer» y «vencido»', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ id: 1, fecha_fin: day(7) }] })
      .mockResolvedValueOnce({ rows: [{ id: 2, fecha_fin: day(-1) }] });
    const res = await request(app).get('/contratos/estados').set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.find((c) => c.id === 1).estado).toBe('por_vencer');
    expect(res.body.find((c) => c.id === 2).estado).toBe('vencido');
  });

  it.each([
    ['(a) término en hoy+180 → activo', 180, 'activo'],
    ['(b) término en hoy+7 → vence', 7, 'vence'],
    ['(c) término en hoy−1 → expirado', -1, 'expirado'],
  ])('%s al consultar el contrato', async (_t, offset, estado) => {
    query.mockResolvedValue({ rows: [{ id: 1, cliente_id: 1, fecha_inicio: day(-30), fecha_fin: day(offset) }] });
    const res = await request(app).get('/contratos/1').set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.estado).toBe(estado);
  });

  it('(d) fecha de término anterior a la de inicio → rechazado y NO persiste', async () => {
    const res = await crear({ fecha_inicio: day(-1), fecha_fin: day(-10) });
    expect(res.status).toBe(400);
    expect(inserted('contratos')).toBe(false);
  });

  it('contrato válido → 201', async () => {
    expect((await crear()).status).toBe(201);
  });
});

describe('CP-07 · Adjuntar documentos del contrato', () => {
  const pdf = { name: 'doc.pdf', type: 'application/pdf', data: Buffer.from('%PDF-1.4 test') };

  it.each([
    ['pdf', 'doc.pdf', 'application/pdf'],
    ['doc', 'doc.doc', 'application/msword'],
    ['ppt', 'doc.ppt', 'application/vnd.ms-powerpoint'],
    ['jpg', 'img.jpg', 'image/jpeg'],
    ['png', 'img.png', 'image/png'],
  ])('formato permitido %s → se guarda en documentos_contrato', async (_f, name, type) => {
    const res = await crear({}, { name, type, data: Buffer.from('contenido') });
    expect(res.status).toBe(201);
    expect(inserted('documentos_contrato')).toBe(true);
  });

  it('ejecutable renombrado como .pdf → rechazado con mensaje claro', async () => {
    const res = await crear({}, { name: 'virus.pdf', type: 'application/x-msdownload', data: Buffer.from('MZ\x90\x00') });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
    expect(inserted('documentos_contrato')).toBe(false);
  });

  it('archivo de 25 MB (> 10 MB) → rechazado', async () => {
    const res = await crear({}, { ...pdf, data: Buffer.alloc(25 * 1024 * 1024, 1) });
    expect([400, 413]).toContain(res.status);
    expect(inserted('documentos_contrato')).toBe(false);
  });

  it('nombre con secuencias de ruta (../) → rechazado', async () => {
    const res = await crear({}, { ...pdf, name: '../../etc/evil.pdf' });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
  });
});
