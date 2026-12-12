// Script de Lighthouse CI (puppeteerScript): crea una empresa con datos, deja la sesion iniciada en
// localStorage y vacia la cache HTTP para que el panel se mida como primera carga.
const API = process.env.API_URL || 'http://localhost:4450';
const WEB = process.env.WEB_URL || 'http://localhost:3350';
const PASSWORD = 'Atl@s-Segura#2026';

async function post(ruta, body, token) {
  const res = await fetch(`${API}${ruta}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`POST ${ruta} respondió ${res.status}`);
  return res.json();
}

module.exports = async (browser) => {
  const id = Date.now().toString(36);
  const nombre_usuario = `lh_${id}`;
  await post('/empresas', {
    usuario: { nombre_usuario, contrasena_hash: PASSWORD, correo: `${nombre_usuario}@atlas-test.cl` },
    empresa: { nombre: `Empresa ${id}`, direccion: 'Calle 1', telefono: '+56911111111', correo: `emp_${id}@atlas-test.cl` },
  });
  const { token } = await post('/autenticacion/login', { nombre_usuario, password: PASSWORD });
  for (let i = 0; i < 5; i++) {
    const cliente = await post('/clientes', { nombre: `Cliente ${i}`, correo: `c${i}_${id}@atlas-test.cl` }, token);
    await post('/contratos', { cliente_id: cliente.id, titulo: `Contrato ${i}`, fecha_inicio: '2026-01-01', fecha_fin: '2030-01-01' }, token);
  }

  const page = await browser.newPage();
  await page.goto(`${WEB}/login`);
  await page.evaluate(
    (sesion) => {
      localStorage.setItem('token', sesion.token);
      localStorage.setItem('user', JSON.stringify({ nombre_usuario: sesion.nombre_usuario }));
      localStorage.setItem('role', 'administrador');
    },
    { token, nombre_usuario },
  );
  const cdp = await page.createCDPSession();
  await cdp.send('Network.clearBrowserCache');
  await page.close();
};
