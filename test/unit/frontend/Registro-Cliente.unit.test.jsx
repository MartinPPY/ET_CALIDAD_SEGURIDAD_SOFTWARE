// CP-03 y CP-05 (unitario, frontend): registro en 2 pasos y formulario de cliente
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { toast, api } = vi.hoisted(() => ({
  toast: { success: vi.fn(), error: vi.fn() },
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}));
vi.mock('sonner', () => ({ toast }));
vi.mock('../../../FRONTEND/src/lib/api.jsx', () => ({ api, setAuthToken: vi.fn() }));
vi.mock('../../../FRONTEND/src/hooks/useAuth', () => ({
  useAuth: () => ({ token: 't', role: 'administrador', login: vi.fn(), loading: false }),
}));

import Register from '../../../FRONTEND/src/pages/auth/Register.jsx';
import ClienteForm from '../../../FRONTEND/src/pages/clientes/ClienteForm.jsx';

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset());
  toast.success.mockReset();
  toast.error.mockReset();
});

describe('CP-03 · Registro (UI)', () => {
  const renderRegister = () => render(<MemoryRouter><Register /></MemoryRouter>);

  it('paso 1 incompleto → no avanza al paso de empresa', async () => {
    renderRegister();
    await userEvent.click(screen.getByTestId('button-registro-continuar'));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByTestId('input-registro-nombre-empresa')).not.toBeInTheDocument();
  });

  it('paso 1 completo → avanza al formulario de empresa', async () => {
    renderRegister();
    await userEvent.type(screen.getByTestId('input-registro-nombre-usuario'), 'nuevo');
    await userEvent.type(screen.getByTestId('input-registro-correo'), 'nuevo@atlas.cl');
    await userEvent.type(screen.getByTestId('input-registro-password'), 'Atl@s-Segura#2026');
    await userEvent.click(screen.getByTestId('button-registro-continuar'));
    expect(await screen.findByTestId('input-registro-nombre-empresa')).toBeInTheDocument();
  });

  it('rechaza una contraseña que no cumple la política (8 caracteres sin símbolo)', async () => {
    renderRegister();
    await userEvent.type(screen.getByTestId('input-registro-nombre-usuario'), 'nuevo');
    await userEvent.type(screen.getByTestId('input-registro-correo'), 'nuevo@atlas.cl');
    await userEvent.type(screen.getByTestId('input-registro-password'), 'Abcdefg1');
    await userEvent.click(screen.getByTestId('button-registro-continuar'));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByTestId('input-registro-nombre-empresa')).not.toBeInTheDocument();
  });
});

describe('CP-05 · Formulario de cliente (UI)', () => {
  const renderForm = () => render(<MemoryRouter><ClienteForm /></MemoryRouter>);

  it('nombre y correo vacíos → muestra error y no llama a la API', async () => {
    renderForm();
    await userEvent.click(screen.getByTestId('button-cliente-guardar'));
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/campos requeridos/i));
    expect(api.post).not.toHaveBeenCalled();
  });

  it('datos válidos → POST /clientes y confirmación', async () => {
    api.post.mockResolvedValue({ data: { id: 1 } });
    renderForm();
    await userEvent.type(screen.getByLabelText(/^Nombre completo/), 'Cliente Ñandú');
    await userEvent.type(screen.getByLabelText(/^Correo \*?$/), 'cliente@atlas.cl');
    await userEvent.click(screen.getByTestId('button-cliente-guardar'));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/clientes', expect.objectContaining({ nombre: 'Cliente Ñandú', correo: 'cliente@atlas.cl' })));
    expect(toast.success).toHaveBeenCalledWith('Cliente creado');
  });

  it('correo sin arroba → se valida el formato antes de enviar', async () => {
    renderForm();
    await userEvent.type(screen.getByLabelText(/^Nombre completo/), 'Cliente');
    await userEvent.type(screen.getByLabelText(/^Correo \*?$/), 'sinarroba.cl');
    await userEvent.click(screen.getByTestId('button-cliente-guardar'));
    expect(api.post).not.toHaveBeenCalled();
  });
});
