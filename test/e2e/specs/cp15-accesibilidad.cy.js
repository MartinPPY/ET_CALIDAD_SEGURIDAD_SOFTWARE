// CP-15 (e2e): contraste y etiquetas con axe-core, errores de formulario y acceso a contratos.
// El cuestionario SUS se evalua aparte (usability/sus.mjs).
import { uid } from '../support/commands';

// Criterio de aceptacion: cero violaciones en contraste y etiquetas. Se cuenta cualquier impacto,
// porque axe clasifica el contraste como "serious" y nunca como "critical".
const CONTRASTE_Y_ETIQUETAS = [
  'color-contrast',
  'label',
  'label-title-only',
  'select-name',
  'button-name',
  'link-name',
  'input-button-name',
  'input-image-alt',
  'image-alt',
  'aria-command-name',
  'aria-input-field-name',
  'aria-toggle-field-name',
  'form-field-multiple-labels',
];

const analizar = (pagina, reglas = CONTRASTE_Y_ETIQUETAS) => {
  cy.readFile('node_modules/axe-core/axe.min.js', { log: false }).then((source) => {
    cy.window({ log: false }).then((win) => win.eval(source));
  });
  cy.window({ log: false })
    .then({ timeout: 60000 }, (win) => win.axe.run(win.document, { runOnly: { type: 'rule', values: reglas } }))
    .then((result) => {
      const violaciones = result.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        help: v.help,
        nodos: v.nodes.map((n) => n.target.join(' ')),
      }));
      cy.writeFile(`reports/axe/${pagina}.json`, violaciones).then(() => {
        const resumen = violaciones.map((v) => `${v.id} (${v.impact}, ${v.nodos.length})`).join(', ');
        expect(violaciones.length, `violaciones en ${pagina}: ${resumen}`).to.eq(0);
      });
    });
};

describe('CP-15 · Usabilidad y accesibilidad (UI)', () => {
  const nombreCliente = `Accesible ${uid()}`;
  let admin;

  before(() => {
    cy.seedCompany().then((ctx) => {
      admin = ctx.admin;
      cy.apiCreateCliente(admin.token, { nombre: nombreCliente }).then((cliente) => {
        cy.request({
          method: 'POST',
          url: `${Cypress.env('apiUrl')}/contratos`,
          headers: { Authorization: `Bearer ${admin.token}` },
          body: { cliente_id: cliente.id, titulo: 'Contrato CP-15', fecha_inicio: '2026-01-01', fecha_fin: '2030-01-01' },
        });
      });
    });
  });

  const PUBLICAS = [
    ['login', '/login', '[data-testid=button-login]'],
    ['registro', '/registro', '[data-testid=button-registro-continuar]'],
  ];
  PUBLICAS.forEach(([nombre, ruta, listo]) => {
    it(`${nombre}: contraste y etiquetas sin violaciones`, () => {
      cy.visit(ruta);
      cy.get(listo).should('be.visible');
      analizar(nombre);
    });
  });

  const PRIVADAS = [
    ['inicio', '/home', () => cy.contains(/próximos a vencer/i, { timeout: 30000 })],
    ['clientes', '/clientes', () => cy.contains(nombreCliente, { timeout: 30000 })],
    ['cliente-nuevo', '/clientes/nuevo', () => cy.get('[data-testid=button-cliente-guardar]')],
    ['contratos', '/contratos', () => cy.contains('Contrato CP-15', { timeout: 30000 })],
    ['contrato-nuevo', '/contratos/nuevo', () => cy.get('[data-testid=button-contrato-guardar]')],
  ];
  PRIVADAS.forEach(([nombre, ruta, esperar]) => {
    it(`${nombre}: contraste y etiquetas sin violaciones`, () => {
      cy.visitAs(admin, 'administrador', ruta);
      esperar().should('be.visible');
      analizar(nombre);
    });
  });

  it('controles de tamaño suficiente (24 px) en el listado de clientes', () => {
    cy.visitAs(admin, 'administrador', '/clientes');
    cy.contains(nombreCliente, { timeout: 30000 }).should('be.visible');
    analizar('clientes-tamano-controles', ['target-size']);
  });

  it('un error de formulario se explica y marca el campo afectado', () => {
    cy.visitAs(admin, 'administrador', '/clientes/nuevo');
    cy.get('[data-testid=button-cliente-guardar]').click();
    cy.contains(/campos requeridos/i).should('be.visible');
    cy.get('[data-testid=input-cliente-nombre]').should('have.attr', 'aria-invalid', 'true');
  });

  it('desde el inicio se llega a un contrato del cliente en dos pasos', () => {
    cy.visitAs(admin, 'administrador', '/home');
    cy.get('[data-testid=link-nav-contratos]').click();
    cy.contains('tr', nombreCliente, { timeout: 30000 }).click();
    cy.location('pathname').should('match', /^\/contratos\/\d+$/);
  });
});
