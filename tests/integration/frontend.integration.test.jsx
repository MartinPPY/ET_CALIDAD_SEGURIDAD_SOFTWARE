import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import jwt from 'jsonwebtoken';

import AuthProvider from '../../FRONTEND/src/context/AuthContext.jsx';
import { RequireAuth } from '../../FRONTEND/src/components/RoleGuard.jsx';
import { api, setAuthToken } from '../../FRONTEND/src/lib/api.jsx';
import Login from '../../FRONTEND/src/pages/auth/Login.jsx';
import ContratoDetalle from '../../FRONTEND/src/pages/contratos/ContratoDetalle.jsx';

const resolveInputElement = (element) =>
  element.tagName === 'INPUT' ? element : element.querySelector('input') || element;

describe('Suite de Integración Frontend - Sistema de Gestión Atlas', () => {
  beforeEach(() => {
    localStorage.clear();
    setAuthToken(null);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    setAuthToken(null);
    vi.restoreAllMocks();
  });

  it('CP-INT-FE-01: Flujo integral de Login autentica vía /autenticacion/login, decodifica JWT, persiste sesión y navega a /home protegido', async () => {
    const user = userEvent.setup();
    const fakeJwt = jwt.sign({ usuarioId: 10, empresaId: 2 }, 'atlas-int-secret');
    const postSpy = vi.spyOn(api, 'post').mockResolvedValueOnce({
      data: { token: fakeJwt },
    });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route
              path="/home"
              element={
                <RequireAuth>
                  <div data-testid="home-protected">Panel Principal Atlas</div>
                </RequireAuth>
              }
            />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );

    const usernameInput = resolveInputElement(screen.getByTestId('input-nombre-usuario'));
    const passwordInput = resolveInputElement(screen.getByTestId('input-password'));
    const submitButton = screen.getByTestId('button-login');

    await user.clear(usernameInput);
    await user.type(usernameInput, 'ejecutivo.atlas');
    await user.clear(passwordInput);
    await user.type(passwordInput, 'ClaveSegura2026!');
    await user.click(submitButton);

    await waitFor(() => {
      expect(screen.getByTestId('home-protected')).toBeInTheDocument();
    });

    expect(postSpy).toHaveBeenCalledWith('/autenticacion/login', {
      nombre_usuario: 'ejecutivo.atlas',
      password: 'ClaveSegura2026!',
    });

    expect(localStorage.getItem('token')).toBe(fakeJwt);
    const storedUser = JSON.parse(localStorage.getItem('user'));
    expect(storedUser).toMatchObject({
      nombre_usuario: 'ejecutivo.atlas',
      usuarioId: 10,
      empresaId: 2,
    });
  });

  it('CP-INT-FE-02: Login fallido (HTTP 401) mantiene al usuario en /login y no persiste token en localStorage', async () => {
    const user = userEvent.setup();
    const unauthorizedError = Object.assign(new Error('Unauthorized'), {
      response: {
        status: 401,
        data: { error: 'Credenciales inválidas', glosa: 'Usuario o contraseña incorrectos' },
      },
    });
    const postSpy = vi.spyOn(api, 'post').mockRejectedValueOnce(unauthorizedError);

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route
              path="/home"
              element={
                <RequireAuth>
                  <div data-testid="home-protected">Panel Principal Atlas</div>
                </RequireAuth>
              }
            />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );

    const usernameInput = resolveInputElement(screen.getByTestId('input-nombre-usuario'));
    const passwordInput = resolveInputElement(screen.getByTestId('input-password'));
    const submitButton = screen.getByTestId('button-login');

    await user.type(usernameInput, 'usuario.invalido');
    await user.type(passwordInput, 'claveErronea');
    await user.click(submitButton);

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledTimes(1);
    });

    expect(screen.getByTestId('button-login')).toBeInTheDocument();
    expect(screen.queryByTestId('home-protected')).not.toBeInTheDocument();
    expect(localStorage.getItem('token')).toBeNull();
  });

  it('CP-INT-FE-03: ContratoDetalle montado en /contratos/55 consulta API y renderiza título, fechas, descripción y enlace PDF', async () => {
    const validJwt = jwt.sign({ usuarioId: 10, empresaId: 2 }, 'atlas-int-secret');
    localStorage.setItem('token', validJwt);
    localStorage.setItem('role', 'administrador');

    const getSpy = vi.spyOn(api, 'get').mockResolvedValueOnce({
      data: {
        id: 55,
        titulo: 'Contrato Marco Servicios Cloud Atlas',
        cliente_id: 18,
        fecha_inicio: '2026-03-01',
        fecha_fin: '2027-03-01',
        descripcion: 'Gestión documental y respaldo legal multiempresa',
      },
    });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/contratos/55']}>
          <Routes>
            <Route
              path="/contratos/:id"
              element={
                <RequireAuth>
                  <ContratoDetalle />
                </RequireAuth>
              }
            />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );

    expect(await screen.findByText('Contrato Marco Servicios Cloud Atlas')).toBeInTheDocument();
    expect(getSpy).toHaveBeenCalledWith('/contratos/55');
    expect(screen.getByText('Inicio: 2026-03-01')).toBeInTheDocument();
    expect(screen.getByText('Fin: 2027-03-01')).toBeInTheDocument();
    expect(
      screen.getByText('Descripción: Gestión documental y respaldo legal multiempresa')
    ).toBeInTheDocument();

    const pdfLink = screen.getByRole('link', { name: /ver archivo/i });
    expect(pdfLink).toHaveAttribute('href', expect.stringContaining('/contratos/55/file'));
  });

  it('CP-INT-FE-04: La ayuda pública "Guía inicial" en Login.jsx NO debe divulgar credenciales válidas por defecto (admin / editor)', async () => {
    const user = userEvent.setup();

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<Login />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );

    const guiaTrigger = screen.getByRole('button', { name: /guía inicial/i });
    await user.click(guiaTrigger);

    await screen.findByText(/usuarios predeterminados/i);

    const exposedPublicText = document.body.textContent || '';
    expect(exposedPublicText).not.toMatch(/\badmin\b/i);
    expect(exposedPublicText).not.toMatch(/\beditor\b/i);
  });
});
