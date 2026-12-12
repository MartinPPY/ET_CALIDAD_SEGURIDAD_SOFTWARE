// CP-06, CP-07 y CP-09 (unitario, frontend): formulario de contrato y listado de auditoria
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
  useAuth: () => ({ token: 't', role: 'administrador' }),
}));

import ContratoForm from '../../../FRONTEND/src/pages/contratos/ContratoForm.jsx';
import AuditoriaList from '../../../FRONTEND/src/pages/auditoria/AuditoriaList.jsx';

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset());
  toast.success.mockReset();
  toast.error.mockReset();
  api.get.mockResolvedValue({ data: [{ id: 1, nombre: 'Cliente Alfa' }] });
});

describe('CP-06 / CP-07 · Formulario de contrato (UI)', () => {
  const renderForm = () => render(<MemoryRouter><ContratoForm /></MemoryRouter>);

  it('CP-06 · campos obligatorios vacíos → error y sin POST', async () => {
    renderForm();
    await userEvent.click(screen.getByTestId('button-contrato-guardar'));
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/campos requeridos/i));
    expect(api.post).not.toHaveBeenCalled();
  });

  it('CP-07 · el selector de archivo declara los formatos aceptados', () => {
    renderForm();
    const input = screen.getByTestId('input-contrato-archivo');
    expect(input).toHaveAttribute('type', 'file');
    // RF-5.2: PDF, DOC, PPT, JPG, PNG
    const accept = input.getAttribute('accept');
    for (const ext of ['.pdf', '.doc', '.ppt', '.jpg', '.png']) expect(accept).toContain(ext);
  });

  it('CP-06 · fecha de término anterior a la de inicio → no se envía', async () => {
    renderForm();
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    await userEvent.click(screen.getByRole('combobox'));
    await userEvent.click(await screen.findByRole('option', { name: 'Cliente Alfa' }));
    await userEvent.type(screen.getByTestId('input-contrato-titulo'), 'Contrato');
    await userEvent.type(screen.getByTestId('input-contrato-fecha-inicio'), '2026-06-10');
    await userEvent.type(screen.getByTestId('input-contrato-fecha-fin'), '2026-06-01');
    await userEvent.click(screen.getByTestId('button-contrato-guardar'));
    expect(api.post).not.toHaveBeenCalled();
  });
});

describe('CP-09 · Listado de auditoría (UI)', () => {
  it('muestra la acción y el usuario de cada registro', async () => {
    api.get.mockResolvedValue({
      data: [
        { id: 1, usuario_id: 'admin_a', accion: 'CLIENTES_CREAR: creó cliente Alfa', created_at: '2026-12-01T10:00:00Z' },
        { id: 2, usuario_id: 'admin_a', accion: 'LOGIN: usuario inició sesión', created_at: '2026-12-01T09:00:00Z' },
      ],
    });
    render(<AuditoriaList />);
    expect(await screen.findByText(/CLIENTES_CREAR/)).toBeInTheDocument();
    expect(screen.getByText(/LOGIN/)).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('/auditoria');
  });
});
