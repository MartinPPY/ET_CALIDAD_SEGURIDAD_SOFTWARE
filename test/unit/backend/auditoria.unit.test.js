// CP-09 (unitario, backend): registro de auditoria de acciones criticas
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { bearer, mountRouter, query, signToken } from '../../helpers/backend-unit.js';

const clients = mountRouter('clients.js', '/clientes');
const contracts = mountRouter('contracts.js', '/contratos');
const empresaUsuarios = mountRouter('empresa_usuarios.js', '/empresa-usuarios');
const token = signToken({ nombreUsuario: 'admin_a' });

const auditCalls = () => query.mock.calls.filter(([sql]) => /INSERT INTO auditoria/.test(sql));

beforeEach(() => {
  query.mockReset();
  query.mockResolvedValue({ rows: [{ id: 1, nombre: 'X', cliente_id: 1 }] });
});

describe('CP-09 · Registro de auditoría', () => {
  it('crear cliente → exactamente 1 registro con usuario y acción', async () => {
    await request(clients).post('/clientes').set(bearer(token)).send({ nombre: 'Cliente Alfa', correo: 'a@a.cl' });
    expect(auditCalls()).toHaveLength(1);
    const [, params] = auditCalls()[0];
    expect(params[0]).toBe('admin_a');
    expect(params[1]).toMatch(/CLIENTES_CREAR/);
  });

  it('editar cliente → registro de auditoría', async () => {
    await request(clients).put('/clientes/1').set(bearer(token)).send({ nombre: 'Nuevo', correo: 'n@n.cl' });
    expect(auditCalls().length).toBeGreaterThanOrEqual(1);
    expect(auditCalls()[0][1][1]).toMatch(/CLIENTES_/);
  });

  it('eliminar cliente → registro de auditoría', async () => {
    await request(clients).delete('/clientes/1').set(bearer(token));
    expect(auditCalls().length).toBeGreaterThanOrEqual(1);
  });

  it('crear contrato con documento → registro de auditoría', async () => {
    await request(contracts)
      .post('/contratos')
      .set(bearer(token))
      .field('cliente_id', '1')
      .field('titulo', 'C')
      .field('fecha_inicio', '2026-01-01')
      .field('fecha_fin', '2026-12-31')
      .attach('file', Buffer.from('%PDF-1.4'), { filename: 'a.pdf', contentType: 'application/pdf' });
    expect(auditCalls().length).toBeGreaterThanOrEqual(1);
    expect(auditCalls()[0][1][1]).toMatch(/CONTRATOS_/);
  });

  it('crear usuario de empresa → registro de auditoría', async () => {
    await request(empresaUsuarios).post('/empresa-usuarios').set(bearer(token)).send({ usuario_id: 5, rol_id: 2 });
    expect(auditCalls()).toHaveLength(1);
    expect(auditCalls()[0][1][1]).toMatch(/EMPRESA_USUARIOS_CREAR/);
  });

  it('los registros no contienen contraseñas ni tokens', async () => {
    await request(empresaUsuarios)
      .post('/empresa-usuarios')
      .set(bearer(token))
      .send({ nombre_usuario: 'nuevo', contrasena_hash: 'Sup3r#Secreta!', correo: 'n@n.cl', rol_id: 2 });
    const texto = auditCalls().map(([, p]) => p.join(' ')).join(' ');
    expect(texto).not.toContain('Sup3r#Secreta!');
    expect(texto).not.toContain(token);
    expect(texto.toLowerCase()).not.toMatch(/bearer|password|contrase/);
  });

  it('un intento sin token NO escribe auditoría ni datos', async () => {
    const res = await request(clients).delete('/clientes/1');
    expect(res.status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });
});
