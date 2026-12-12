import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const frontendModules = path.resolve(here, '../../FRONTEND/node_modules');
const pinned = ['react', 'react-dom', 'react-router', 'react-router-dom'];

const originalResolve = Module._resolveFilename;
Module._resolveFilename = function patchedResolve(request, parent, isMain, options) {
  if (pinned.some((pkg) => request === pkg || request.startsWith(`${pkg}/`))) {
    return originalResolve.call(this, request, parent, isMain, {
      ...options,
      paths: [frontendModules],
    });
  }
  return originalResolve.call(this, request, parent, isMain, options);
};
