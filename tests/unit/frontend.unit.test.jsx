import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, renderHook, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import jwt from 'jsonwebtoken';

import { RequireAuth, RequireAdmin } from '../../FRONTEND/src/components/RoleGuard.jsx';
import PageHeader from '../../FRONTEND/src/components/PageHeader.jsx';
import { api, setAuthToken } from '../../FRONTEND/src/lib/api.jsx';
import AuthProvider from '../../FRONTEND/src/context/AuthContext.jsx';
import { AuthContext } from '../../FRONTEND/src/context/authContextInstance.js';
import { useAuth } from '../../FRONTEND/src/hooks/useAuth.js';
import theme from '../../FRONTEND/src/theme.js';

describe('Suite Unitaria Frontend - Sistema de Gestión Atlas', () => {
  beforeEach(() => {
    localStorage.clear();
    setAuthToken(null);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    setAuthToken(null);
    vi.restoreAllMocks();
  });

  it('CP-UNIT-FE-01: RequireAuth redirige usuario no autenticado (token: null) a /login y renderiza hijo con token válido', () => {
    const { unmount } = render(
      <AuthContext.Provider value={{ token: null, role: null }}>
        <MemoryRouter initialEntries={['/clientes']}>
          <Routes>
            <Route path="/login" element={<div>Vista Login Atlas</div>} />
            <Route
              path="/clientes"
              element={
                <RequireAuth>
                  <div>Módulo Protegido Clientes</div>
                </RequireAuth>
              }
            />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(screen.getByText('Vista Login Atlas')).toBeInTheDocument();
    expect(screen.queryByText('Módulo Protegido Clientes')).not.toBeInTheDocument();
    unmount();

    render(
      <AuthContext.Provider value={{ token: 'jwt-valido-atlas', role: 'lector' }}>
        <MemoryRouter initialEntries={['/clientes']}>
          <Routes>
            <Route path="/login" element={<div>Vista Login Atlas</div>} />
            <Route
              path="/clientes"
              element={
                <RequireAuth>
                  <div>Módulo Protegido Clientes</div>
                </RequireAuth>
              }
            />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(screen.getByText('Módulo Protegido Clientes')).toBeInTheDocument();
  });

  it('CP-UNIT-FE-02: RequireAdmin bloquea roles "lector" y "editor" y permite acceso a "administrador"', () => {
    const { rerender } = render(
      <AuthContext.Provider value={{ token: 'tok', role: 'lector' }}>
        <RequireAdmin>
          <div>Configuración Usuarios Atlas</div>
        </RequireAdmin>
      </AuthContext.Provider>
    );

    expect(screen.getByText('No autorizado (solo administrador).')).toBeInTheDocument();
    expect(screen.queryByText('Configuración Usuarios Atlas')).not.toBeInTheDocument();

    rerender(
      <AuthContext.Provider value={{ token: 'tok', role: 'editor' }}>
        <RequireAdmin>
          <div>Configuración Usuarios Atlas</div>
        </RequireAdmin>
      </AuthContext.Provider>
    );

    expect(screen.getByText('No autorizado (solo administrador).')).toBeInTheDocument();
    expect(screen.queryByText('Configuración Usuarios Atlas')).not.toBeInTheDocument();

    rerender(
      <AuthContext.Provider value={{ token: 'tok', role: 'administrador' }}>
        <RequireAdmin>
          <div>Configuración Usuarios Atlas</div>
        </RequireAdmin>
      </AuthContext.Provider>
    );

    expect(screen.getByText('Configuración Usuarios Atlas')).toBeInTheDocument();
    expect(screen.queryByText('No autorizado (solo administrador).')).not.toBeInTheDocument();
  });

  it('CP-UNIT-FE-03: PageHeader renderiza título de sección y botones de acción correctamente', () => {
    render(
      <PageHeader
        title="Contratos Corporativos Atlas"
        actions={<button type="button">Crear Contrato</button>}
      />
    );

    expect(screen.getByText('Contratos Corporativos Atlas')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Crear Contrato' })).toBeInTheDocument();
  });

  it('CP-UNIT-FE-04: api.jsx setAuthToken e interceptor Axios adjuntan Bearer token en /clientes y lo omiten en /autenticacion/login', async () => {
    setAuthToken('token-defaults-123');
    expect(api.defaults.headers.common.Authorization).toBe('Bearer token-defaults-123');

    setAuthToken(null);
    expect(api.defaults.headers.common.Authorization).toBeUndefined();

    localStorage.setItem('token', 'token-storage-atlas-999');

    const mockAdapter = async (config) => ({
      data: { ok: true },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    });

    const protectedRes = await api.get('/clientes', { adapter: mockAdapter });
    expect(protectedRes.config.headers.Authorization).toBe('Bearer token-storage-atlas-999');

    const loginRes = await api.post(
      '/autenticacion/login',
      { nombre_usuario: 'operador', password: 'secret' },
      { adapter: mockAdapter }
    );
    expect(loginRes.config.headers.Authorization).toBeUndefined();
  });

  it('CP-UNIT-FE-05: AuthContext NO debe escalar privilegios a "administrador" por defecto sin claim de rol y logout() debe limpiar "role"', async () => {
    const tokenSinRol = jwt.sign({ usuarioId: 42, empresaId: 2 }, 'test-only-key');
    vi.spyOn(api, 'post').mockResolvedValueOnce({ data: { token: tokenSinRol } });

    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });

    await act(async () => {
      await result.current.login({ nombre_usuario: 'lector_empresa', password: 'Password123!' });
    });

    const assignedRoleOnLogin = result.current.role;

    act(() => {
      result.current.logout();
    });

    const persistedRoleAfterLogout = localStorage.getItem('role');

    expect(assignedRoleOnLogin).not.toBe('administrador');
    expect(persistedRoleAfterLogout).toBeNull();
  });

  it('CP-UNIT-FE-06: theme.js debe definir un color hexadecimal válido de 6 dígitos en background.default y tipografía base >= 16px para adulto mayor', () => {
    expect(theme.palette.background.default).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect(theme.typography.fontSize).toBeGreaterThanOrEqual(16);
  });
});
