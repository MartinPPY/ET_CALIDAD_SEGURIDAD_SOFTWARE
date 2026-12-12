// CP-01 (unitario, frontend): formulario de Login con React Testing Library
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { login, toast } = vi.hoisted(() => ({
  login: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock('../../../FRONTEND/src/hooks/useAuth', () => ({
  useAuth: () => ({ login, loading: false }),
}));
vi.mock('sonner', () => ({ toast }));

import Login from '../../../FRONTEND/src/pages/auth/Login.jsx';

const renderLogin = () =>
  render(
    <MemoryRouter initialEntries={['/login']}>
      <Login />
    </MemoryRouter>,
  );

beforeEach(() => {
  login.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
});

describe('CP-01 · Login (UI)', () => {
  it('(a) credenciales correctas → llama a login con usuario y contraseña', async () => {
    login.mockResolvedValue();
    renderLogin();
    await userEvent.type(screen.getByTestId('input-nombre-usuario'), 'admin_a');
    await userEvent.type(screen.getByTestId('input-password'), 'Clave#Segura1');
    await userEvent.click(screen.getByTestId('button-login'));
    await waitFor(() => expect(login).toHaveBeenCalledWith({ nombre_usuario: 'admin_a', password: 'Clave#Segura1' }));
    expect(toast.success).toHaveBeenCalled();
  });

  it('(b)(c) credenciales inválidas → mensaje genérico, sin revelar si el usuario existe', async () => {
    login.mockRejectedValue(new Error('401'));
    renderLogin();
    await userEvent.type(screen.getByTestId('input-nombre-usuario'), 'fantasma');
    await userEvent.type(screen.getByTestId('input-password'), 'x');
    await userEvent.click(screen.getByTestId('button-login'));
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(toast.error.mock.calls[0][0]).toMatch(/credenciales inv/i);
    expect(toast.error.mock.calls[0][0]).not.toMatch(/usuario no existe|contraseña incorrecta/i);
  });

  it('(d) campos vacíos → no se envía la solicitud', async () => {
    renderLogin();
    await userEvent.click(screen.getByTestId('button-login'));
    await new Promise((r) => setTimeout(r, 50));
    expect(login).not.toHaveBeenCalled();
  });

  it('el campo de contraseña oculta el texto (type=password)', () => {
    renderLogin();
    expect(screen.getByTestId('input-password')).toHaveAttribute('type', 'password');
  });
});
