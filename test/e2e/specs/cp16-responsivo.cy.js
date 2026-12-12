// CP-16 (e2e): login, listado de clientes y carga de documento en movil, tablet y escritorio,
// sin elementos cortados ni superpuestos. Las capturas quedan en e2e/screenshots como evidencia.
import { PASSWORD, uid } from '../support/commands';

const RESOLUCIONES = [
  ['móvil', 375, 667],
  ['tablet', 768, 1024],
  ['escritorio', 1366, 768],
];

const captura = (nombre) => cy.screenshot(`cp16-${nombre}`, { capture: 'viewport', overwrite: true });

const sinDesborde = () =>
  cy.document().should((doc) => {
    expect(doc.documentElement.scrollWidth, 'ancho de la página').to.be.at.most(doc.defaultView.innerWidth + 1);
  });

// El elemento cabe entero en el ancho de la ventana y nada lo tapa. Se desplaza en vertical (ventana o
// menu lateral) y se anula el desplazamiento horizontal, que ocultaria los cortes.
const entero = (selector) =>
  cy.get(selector, { timeout: 30000 }).should(($el) => {
    const el = $el[0];
    const win = el.ownerDocument.defaultView;
    el.scrollIntoView({ block: 'center', inline: 'nearest' });
    for (let padre = el.parentElement; padre; padre = padre.parentElement) padre.scrollLeft = 0;
    const r = el.getBoundingClientRect();
    expect(r.width, `${selector} visible`).to.be.greaterThan(0);
    expect(r.left, `${selector} sin corte a la izquierda`).to.be.at.least(-1);
    expect(r.right, `${selector} sin corte a la derecha`).to.be.at.most(win.innerWidth + 1);
    const encima = el.ownerDocument.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    expect(el.contains(encima), `${selector} sin elementos superpuestos`).to.eq(true);
  });

describe('CP-16 · Compatibilidad y diseño responsivo (UI)', () => {
  const nombreCliente = `Responsivo ${uid()}`;
  let admin;

  before(() => {
    cy.seedCompany().then((ctx) => {
      admin = ctx.admin;
      cy.apiCreateCliente(admin.token, { nombre: nombreCliente });
    });
  });

  RESOLUCIONES.forEach(([tipo, ancho, alto]) => {
    describe(`${tipo} ${ancho}×${alto}`, () => {
      beforeEach(() => cy.viewport(ancho, alto));

      it(`inicio de sesión completo y sin cortes en ${tipo}`, () => {
        cy.visit('/login');
        cy.get('[data-testid=button-login]').should('exist');
        captura(`${ancho}x${alto}-login`);
        sinDesborde();
        entero('[data-testid=input-nombre-usuario]');
        entero('[data-testid=input-password]');
        entero('[data-testid=button-login]');
        cy.get('[data-testid=input-nombre-usuario]').type(admin.nombre_usuario);
        cy.get('[data-testid=input-password]').type(PASSWORD, { log: false });
        cy.get('[data-testid=button-login]').click();
        cy.location('pathname', { timeout: 30000 }).should('eq', '/home');
      });

      it(`listado de clientes completo y sin cortes en ${tipo}`, () => {
        cy.visitAs(admin, 'administrador', '/clientes');
        cy.contains(nombreCliente, { timeout: 30000 }).should('exist');
        captura(`${ancho}x${alto}-clientes`);
        sinDesborde();
        entero('[data-testid=link-nav-contratos]');
        entero('[data-testid=button-layout-logout]');
        entero('main h5');
        entero('main [role=tab]:last');
        entero(`main td:contains("${nombreCliente}")`);
      });

      it(`carga de documento completa y sin cortes en ${tipo}`, () => {
        cy.visitAs(admin, 'administrador', '/contratos/nuevo');
        cy.get('[data-testid=button-contrato-guardar]').should('exist');
        captura(`${ancho}x${alto}-documento`);
        sinDesborde();
        entero('[data-testid=input-contrato-titulo]');
        entero('[data-testid=button-contrato-guardar]');
        cy.get('[role="combobox"]').first().click();
        cy.contains('li', nombreCliente, { timeout: 30000 }).click();
        cy.get('[data-testid=input-contrato-titulo]').type(`Contrato ${tipo}`);
        cy.get('[data-testid=input-contrato-fecha-inicio]').type('2026-01-01');
        cy.get('[data-testid=input-contrato-fecha-fin]').type('2030-01-01');
        cy.get('[data-testid=input-contrato-archivo]').selectFile('e2e/fixtures/contrato.pdf', { force: true });
        cy.get('[data-testid=button-contrato-guardar]').click();
        cy.contains(/contrato creado/i).should('be.visible');
      });
    });
  });
});
