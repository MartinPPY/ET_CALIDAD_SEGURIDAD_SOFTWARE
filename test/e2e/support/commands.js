const PASSWORD = 'Atl@s-Segura#2026';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const api = (path) => `${Cypress.env('apiUrl')}${path}`;

/** Registra empresa + admin (y opcionalmente un editor) por API. Devuelve credenciales y tokens. */
Cypress.Commands.add('seedCompany', (opts = {}) => {
  const id = uid();
  const admin = { nombre_usuario: `adm_${id}`, password: PASSWORD, correo: `adm_${id}@atlas-test.cl` };
  const editor = { nombre_usuario: `edi_${id}`, password: PASSWORD, correo: `edi_${id}@atlas-test.cl` };
  const out = { admin, editor, id };
  return cy
    .request('POST', api('/empresas'), {
      usuario: { nombre_usuario: admin.nombre_usuario, contrasena_hash: PASSWORD, correo: admin.correo },
      empresa: { nombre: `Empresa ${id}`, direccion: 'Calle 1', telefono: '+56911111111', correo: `emp_${id}@atlas-test.cl` },
    })
    .then(() => cy.request('POST', api('/autenticacion/login'), { nombre_usuario: admin.nombre_usuario, password: PASSWORD }))
    .then((res) => {
      admin.token = res.body.token;
      if (!opts.withEditor) return out;
      return cy
        .request({
          method: 'POST',
          url: api('/empresa-usuarios'),
          headers: { Authorization: `Bearer ${admin.token}` },
          body: { nombre_usuario: editor.nombre_usuario, contrasena_hash: PASSWORD, correo: editor.correo, rol_id: 2 },
        })
        .then(() => cy.request('POST', api('/autenticacion/login'), { nombre_usuario: editor.nombre_usuario, password: PASSWORD }))
        .then((r) => {
          editor.token = r.body.token;
          return out;
        });
    })
    .then(() => out);
});

/** Crea un cliente por API y devuelve su cuerpo. */
Cypress.Commands.add('apiCreateCliente', (token, overrides = {}) => {
  const id = uid();
  return cy
    .request({
      method: 'POST',
      url: api('/clientes'),
      headers: { Authorization: `Bearer ${token}` },
      body: { nombre: `Cliente ${id}`, correo: `c_${id}@atlas-test.cl`, telefono: '+56987654321', direccion: 'Calle 1', ...overrides },
    })
    .its('body');
});

/** Abre la app con la sesión ya iniciada (token en localStorage) y el rol indicado. */
Cypress.Commands.add('visitAs', (user, role, path = '/home') => {
  cy.visit(path, {
    onBeforeLoad(win) {
      win.localStorage.setItem('token', user.token);
      win.localStorage.setItem('user', JSON.stringify({ nombre_usuario: user.nombre_usuario }));
      win.localStorage.setItem('role', role);
    },
  });
});

/** Inicia sesión por la interfaz. */
Cypress.Commands.add('loginUi', (user, password = PASSWORD) => {
  cy.visit('/login');
  cy.get('[data-testid=input-nombre-usuario]').clear().type(user);
  cy.get('[data-testid=input-password]').clear().type(password, { log: false });
  cy.get('[data-testid=button-login]').click();
});

export { PASSWORD, uid };
