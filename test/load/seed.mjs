// Prepara los datos de las pruebas de carga y de ZAP: empresa, 25 clientes y sus contratos.
// Imprime solo el token del administrador (el login queda fuera de la medicion).
// Uso: node load/seed.mjs
import { FILES, createAdminSession, createCliente, createContrato } from '../helpers/api.js';

const CLIENTES = 25;
const CONTRATOS = 10;

const { token } = await createAdminSession('carga');

for (let i = 0; i < CLIENTES; i++) {
  const cliente = await createCliente(token);
  if (cliente.status !== 201) throw new Error(`No se pudo crear el cliente: ${cliente.status}`);
  if (i < CONTRATOS) {
    const contrato = await createContrato(token, cliente.body.id, {}, FILES.pdf);
    if (contrato.status !== 201) throw new Error(`No se pudo crear el contrato: ${contrato.status}`);
  }
}

process.stdout.write(token);
