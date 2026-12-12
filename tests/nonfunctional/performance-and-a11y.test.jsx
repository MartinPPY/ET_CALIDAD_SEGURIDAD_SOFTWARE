import http from 'node:http';
import { performance } from 'node:perf_hooks';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import axe from 'axe-core';
import jwt from 'jsonwebtoken';

import AuthProvider from '../../FRONTEND/src/context/AuthContext.jsx';
import { api, setAuthToken } from '../../FRONTEND/src/lib/api.jsx';
import Login from '../../FRONTEND/src/pages/auth/Login.jsx';
import ContratoDetalle from '../../FRONTEND/src/pages/contratos/ContratoDetalle.jsx';

const API_BASE_URL = process.env.ATLAS_API_URL || 'http://localhost:4450';
const SLA_MAX_MS = 1000;

function measureHttpRequest(path, { method = 'GET', headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const target = new URL(path, API_BASE_URL);
    const payload = body ? JSON.stringify(body) : null;
    const reqHeaders = { ...headers };
    if (payload) {
      reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(payload);
    }

    const start = performance.now();
    const req = http.request(
      {
        hostname: target.hostname,
        port: target.port,
        path: `${target.pathname}${target.search}`,
        method,
        headers: reqHeaders,
      },
      (res) => {
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          const durationMs = Math.round(performance.now() - start);
          resolve({ status: res.statusCode, durationMs, body: raw });
        });
      }
    );

    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

describe('Suite No Funcional (Rendimiento SLA y Accesibilidad / Usabilidad Adulto Mayor) - Atlas', () => {
  beforeEach(() => {
    localStorage.clear();
    setAuthToken(null);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    setAuthToken(null);
    vi.restoreAllMocks();
  });

  it('CP-REND-01: Endpoint de salud GET http://localhost:4450/ responde dentro del SLA (< 1000 ms)', async () => {
    const res = await measureHttpRequest('/');
    expect(res.status).toBeLessThan(500);
    expect(res.durationMs).toBeLessThan(SLA_MAX_MS);
  });

  it('CP-REND-02: Endpoint POST http://localhost:4450/autenticacion/login debe responder dentro del SLA (< 1000 ms)', async () => {
    const res = await measureHttpRequest('/autenticacion/login', {
      method: 'POST',
      body: { nombre_usuario: 'admin', password: 'password_prueba' },
    });

    expect(res.durationMs).toBeLessThan(SLA_MAX_MS);
  });

  it('CP-REND-03: Endpoint GET http://localhost:4450/clientes debe responder dentro del SLA (< 1000 ms)', async () => {
    const token = jwt.sign(
      { usuarioId: 1, empresaId: 1 },
      process.env.JWT_SECRET || 'inseguro',
      { expiresIn: '15m' }
    );

    const res = await measureHttpRequest('/clientes', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.durationMs).toBeLessThan(SLA_MAX_MS);
  });

  it('CP-ACC-01: Escaneo WCAG 2.1 AA con axe-core en Login.jsx verifica etiquetas htmlFor, atributos alt y semántica de botones', async () => {
    const { container } = render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<Login />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );

    expect(container.querySelector('label[for="nombre_usuario"]')).not.toBeNull();
    expect(container.querySelector('label[for="password"]')).not.toBeNull();

    const images = Array.from(container.querySelectorAll('img'));
    for (const img of images) {
      expect(img).toHaveAttribute('alt');
    }

    expect(screen.getByTestId('button-login').tagName).toBe('BUTTON');

    const axeResults = await axe.run(container, {
      runOnly: {
        type: 'tag',
        values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
      },
      rules: {
        'color-contrast': { enabled: false },
      },
    });

    expect(axeResults.violations).toEqual([]);
  });

  it('CP-ACC-02: Prevención de errores para adulto mayor — Eliminar en ContratoDetalle.jsx DEBE solicitar confirmación previa antes de ejecutar api.delete', async () => {
    const user = userEvent.setup();
    const validToken = jwt.sign({ usuarioId: 1, empresaId: 1 }, 'atlas-a11y-test');
    localStorage.setItem('token', validToken);
    localStorage.setItem('role', 'administrador');

    vi.spyOn(api, 'get').mockResolvedValueOnce({
      data: {
        id: 77,
        titulo: 'Contrato Asistencia Preferente Adulto Mayor',
        cliente_id: 9,
        fecha_inicio: '2026-01-01',
        fecha_fin: '2026-12-31',
        descripcion: 'Póliza corporativa anual',
      },
    });

    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const deleteSpy = vi.spyOn(api, 'delete').mockResolvedValue({ data: { ok: true } });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/contratos/77']}>
          <Routes>
            <Route path="/contratos/:id" element={<ContratoDetalle />} />
            <Route path="/contratos" element={<div>Listado Contratos</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );

    const deleteButton = await screen.findByRole('button', { name: /eliminar/i });
    await user.click(deleteButton);

    const confirmationModal =
      screen.queryByRole('dialog') || screen.queryByRole('alertdialog');
    const askedUserConfirmation =
      confirmSpy.mock.calls.length > 0 || Boolean(confirmationModal);

    expect(askedUserConfirmation).toBe(true);
    expect(deleteSpy).not.toHaveBeenCalled();
  });
});
