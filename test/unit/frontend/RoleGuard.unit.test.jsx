// CP-04 (unitario, frontend): guardas de ruta por rol y menu segun rol
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ token: 'abc', role: 'administrador' }));
vi.mock('../../../FRONTEND/src/hooks/useAuth', () => ({
  useAuth: () => ({ ...state, user: { nombre_usuario: 'x' }, logout: vi.fn() }),
}));

import { RequireAdmin, RequireAuth } from '../../../FRONTEND/src/components/RoleGuard.jsx';
import Layout from '../../../FRONTEND/src/components/Layout.jsx';

beforeEach(() => {
  state.token = 'abc';
  state.role = 'administrador';
});

const renderGuard = () =>
  render(
    <MemoryRouter initialEntries={['/secreto']}>
      <Routes>
        <Route path="/login" element={<div>PAGINA LOGIN</div>} />
        <Route
          path="/secreto"
          element={
            <RequireAuth>
              <RequireAdmin>
                <div>CONTENIDO ADMIN</div>
              </RequireAdmin>
            </RequireAuth>
          }
        />
      </Routes>
    </MemoryRouter>,
  );

describe('CP-04 · Guardas de rol (UI)', () => {
  it('visitante sin token es redirigido a /login', () => {
    state.token = null;
    renderGuard();
    expect(screen.getByText('PAGINA LOGIN')).toBeInTheDocument();
  });

  it('administrador accede al contenido protegido', () => {
    renderGuard();
    expect(screen.getByText('CONTENIDO ADMIN')).toBeInTheDocument();
  });

  it.each(['editor', 'lector'])('rol «%s» no accede a rutas de administración', (role) => {
    state.role = role;
    renderGuard();
    expect(screen.queryByText('CONTENIDO ADMIN')).not.toBeInTheDocument();
    expect(screen.getByText(/no autorizado/i)).toBeInTheDocument();
  });

  it('el menú lateral oculta «Usuarios» al editor y lo muestra al administrador', () => {
    state.role = 'editor';
    const { unmount } = render(
      <MemoryRouter>
        <Layout />
      </MemoryRouter>,
    );
    expect(screen.queryByTestId('link-nav-usuarios')).not.toBeInTheDocument();
    unmount();
    state.role = 'administrador';
    render(
      <MemoryRouter>
        <Layout />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('link-nav-usuarios')).toBeInTheDocument();
  });
});
