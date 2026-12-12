import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { vi } from 'vitest';
import jwt from 'jsonwebtoken';

const nodeRequire = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const backendSrc = path.resolve(here, '../../BACKEND/src');

export const TEST_SECRET = 'unit-test-secret';
process.env.JWT_SECRET = TEST_SECRET;

// `pool` simulado: reemplaza BACKEND/src/db.js en la cache de CommonJS
// para no tocar el codigo fuente ni abrir conexiones reales.
export const query = vi.fn();
const dbPath = nodeRequire.resolve(path.join(backendSrc, 'db.js'));
nodeRequire.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: { pool: { query } },
};

// express/supertest se resuelven desde BACKEND/node_modules
const backendRequire = createRequire(path.join(backendSrc, 'app.js'));
const express = backendRequire('express');

/** Monta un router del backend en una app Express aislada. */
export function mountRouter(file, mountPath) {
  const router = nodeRequire(path.join(backendSrc, 'routes', file));
  const app = express();
  app.use(express.json());
  app.use(mountPath, router);
  return app;
}

export function signToken(payload = {}, options = { expiresIn: '1h' }) {
  return jwt.sign(
    { usuarioId: 1, nombreUsuario: 'admin_a', empresaId: 7, empresaUsuarioId: 3, ...payload },
    TEST_SECRET,
    options,
  );
}

export const bearer = (t) => ({ Authorization: `Bearer ${t}` });
