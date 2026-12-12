import request from 'supertest';
import jwt from 'jsonwebtoken';

export const API_URL = process.env.API_URL || 'http://localhost:4450';
export const WEB_URL = process.env.WEB_URL || 'http://localhost:3350';
// Mismo valor por defecto que docker-compose.yml
export const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

export const ROL_ADMIN = 1;
export const ROL_EDITOR = 2;
export const STRONG_PASSWORD = 'Atl@s-Segura#2026';

export const api = () => request(API_URL);

export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const authHeader = (token) => (token ? { Authorization: `Bearer ${token}` } : {});

export function isoDay(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().split('T')[0];
}

/** Token con la firma alterada (CP-02). */
export function tamperToken(token) {
  const [h, p, s] = token.split('.');
  const flipped = (s[0] === 'A' ? 'B' : 'A') + s.slice(1);
  return `${h}.${p}.${flipped}`;
}

/** Token ya expirado, firmado con el secreto del entorno de pruebas (CP-02). */
export function expiredToken(payload = { usuarioId: 1, empresaId: 1, nombreUsuario: 'admin' }) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: -60 });
}

export async function login(nombre_usuario, password) {
  return api().post('/autenticacion/login').send({ nombre_usuario, password });
}

/** Registra usuario + empresa (el primer usuario queda como administrador). */
export async function registerCompany(prefix = 'cp') {
  const id = uid();
  const body = {
    usuario: {
      nombre_usuario: `${prefix}_${id}`,
      contrasena_hash: STRONG_PASSWORD,
      correo: `${prefix}_${id}@atlas-test.cl`,
    },
    empresa: {
      nombre: `Empresa ${prefix} ${id}`,
      direccion: 'Av. Providencia 123',
      telefono: '+56912345678',
      correo: `empresa_${prefix}_${id}@atlas-test.cl`,
    },
  };
  const res = await api().post('/empresas').send(body);
  return { res, body, id };
}

/** Crea empresa + admin y devuelve su token. */
export async function createAdminSession(prefix = 'cp') {
  const { res, body } = await registerCompany(prefix);
  if (res.status !== 201) {
    throw new Error(`No se pudo registrar la empresa de prueba: ${res.status} ${JSON.stringify(res.body)}`);
  }
  const loginRes = await login(body.usuario.nombre_usuario, STRONG_PASSWORD);
  const token = loginRes.body.token;
  const { empresaId } = jwt.decode(token);
  return { token, empresaId, nombre_usuario: body.usuario.nombre_usuario, body };
}

/** Crea un usuario editor (rol 2) en la empresa del admin y devuelve su token. */
export async function createEditorSession(adminToken, prefix = 'ed') {
  const id = uid();
  const nombre_usuario = `${prefix}_${id}`;
  const res = await api()
    .post('/empresa-usuarios')
    .set(authHeader(adminToken))
    .send({
      nombre_usuario,
      contrasena_hash: STRONG_PASSWORD,
      correo: `${nombre_usuario}@atlas-test.cl`,
      rol_id: ROL_EDITOR,
    });
  if (res.status >= 300) {
    throw new Error(`No se pudo crear el editor: ${res.status} ${JSON.stringify(res.body)}`);
  }
  const loginRes = await login(nombre_usuario, STRONG_PASSWORD);
  return { token: loginRes.body.token, nombre_usuario, empresaUsuarioId: res.body.id };
}

export function validCliente(overrides = {}) {
  const id = uid();
  return {
    nombre: `Cliente ${id}`,
    correo: `cliente_${id}@atlas-test.cl`,
    telefono: '+56987654321',
    direccion: 'Calle Falsa 123',
    rut: '12.345.678-5',
    ...overrides,
  };
}

export async function createCliente(token, overrides = {}) {
  return api().post('/clientes').set(authHeader(token)).send(validCliente(overrides));
}

/** Archivos de prueba en memoria (CP-07). */
export const FILES = {
  pdf: { name: 'doc.pdf', type: 'application/pdf', data: Buffer.from('%PDF-1.4 atlas test\n%%EOF') },
  doc: { name: 'doc.doc', type: 'application/msword', data: Buffer.from('DOC atlas test') },
  ppt: { name: 'doc.ppt', type: 'application/vnd.ms-powerpoint', data: Buffer.from('PPT atlas test') },
  jpg: { name: 'img.jpg', type: 'image/jpeg', data: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]) },
  png: {
    name: 'img.png',
    type: 'image/png',
    data: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
};

/** Crea un contrato (multipart). `file` opcional: {name,type,data}. */
export async function createContrato(token, clienteId, fields = {}, file = null) {
  const req = api()
    .post('/contratos')
    .set(authHeader(token))
    .field('cliente_id', String(clienteId))
    .field('titulo', fields.titulo ?? `Contrato ${uid()}`)
    .field('descripcion', fields.descripcion ?? 'Contrato de prueba')
    .field('fecha_inicio', fields.fecha_inicio ?? isoDay(-30))
    .field('fecha_fin', fields.fecha_fin ?? isoDay(180));
  if (file) req.attach('file', file.data, { filename: file.name, contentType: file.type });
  return req;
}
