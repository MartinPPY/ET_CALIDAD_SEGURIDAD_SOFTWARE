# Diseño de Casos de Prueba — Sistema de Gestión Atlas (Punto 4)

Catálogo de **39 nuevos casos de prueba** diseñados para evaluar de forma integral el **Sistema de Gestión Atlas** (Backend Express + PostgreSQL y Frontend React + Vite + MUI) sin modificar su código fuente.

Cada caso especifica:
- **ID y Trazabilidad:** vínculo directo con los requerimientos definidos en `01-plan-de-pruebas.md` (`RF-*`, `RNF-*`, `RSEC-*`, `RNORM-*`).
- **Entradas:** datos, cabeceras, tokens o interacciones de usuario utilizadas.
- **Salida Esperada:** comportamiento exigido por la especificación funcional, de seguridad (OWASP) o calidad (ISO 25010 / WCAG 2.1).
- **Resultado de Iteración:** estado verificado al ejecutar la suite automatizada (`PASS` = cumple requerimiento; `FAIL (Hallazgo)` = defecto o vulnerabilidad detectada y demostrada).

---

## 1. Pruebas Unitarias — Backend (`tests/unit/backend.unit.test.js`)
*Entorno: Node + Supertest en memoria con `pool.query` de PostgreSQL mockeado (aislamiento total sin red ni BD).*

| ID | Req. | Objetivo del Caso | Entradas | Salida Esperada | Resultado Obtenido |
|---|---|---|---|---|---|
| **CP-UNIT-BE-01** | RF-06 / RSEC-01 | Rechazar listado de usuarios sin token Bearer | `GET /usuarios` sin cabecera `Authorization` | HTTP `401`, cuerpo `{ error: "No autorizado" }`, `0` llamadas a `pool.query`. | **PASS** — Rechaza con `401` sin consultar BD. |
| **CP-UNIT-BE-02** | RF-02 / RSEC-01 | Rechazar listado de usuarios cuando el JWT no posee `empresaId` | `GET /usuarios` con `Authorization: Bearer <jwt sin empresaId>` | HTTP `401`, glosa indicando token sin empresa asociada. | **PASS** — Devuelve `401` correctamente. |
| **CP-UNIT-BE-03** | RF-06 | Filtrar usuarios usando el `empresaId` extraído del JWT | `GET /usuarios` con JWT válido (`empresaId: 7`) y mock de 2 filas | HTTP `200`, arreglo JSON con usuarios de la empresa `7` y llamada SQL parametrizada `[7]`. | **PASS** — Consulta parametrizada con `[7]` y retorna `200`. |
| **CP-UNIT-BE-04** | RF-06 / RNF-03 | Validar obligatoriedad de `rol_id` al vincular usuario a empresa | `POST /empresa-usuarios` con JWT válido y body `{ usuario_id: 5 }` (sin `rol_id`) | HTTP `400`, `{ error: "Datos inválidos", glosa: "El campo rol_id es requerido" }`. | **PASS** — Retorna `400` con glosa exacta. |
| **CP-UNIT-BE-05** | RF-06 / RNF-03 | Validar datos mínimos de usuario al crear vínculo empresa-usuario | `POST /empresa-usuarios` con JWT válido y body `{ rol_id: 2 }` (sin `usuario_id` ni datos de usuario) | HTTP `400`, `{ error: "Datos inválidos" }`. | **PASS** — Retorna `400` sin insertar en BD. |
| **CP-UNIT-BE-06** | RF-06 / RF-07 | Crear vínculo empresa-usuario existente y registrar evento de auditoría | `POST /empresa-usuarios` con JWT (`empresaId: 4, nombreUsuario: "admin"`) y `{ usuario_id: 12, rol_id: 2 }` | HTTP `201`, inserción en `empresa_usuarios` y posterior `INSERT INTO auditoria`. | **PASS** — Crea vínculo `201` y registra auditoría. |
| **CP-UNIT-BE-07** | RF-03 / RSEC-01 | Retornar `404` cuando un cliente no existe o pertenece a otra empresa | `GET /clientes/999` con JWT (`empresaId: 4`) y mock `rows: []` | HTTP `404`, `{ error: "No encontrado" }`. | **PASS** — Retorna `404` correctamente. |
| **CP-UNIT-BE-08** | RF-05 | Clasificar contratos unitariamente en estados `por_vencer` y `vencido` | `GET /contratos/estados` con JWT (`empresaId: 4`) y 2 consultas mockeadas | HTTP `200`, registros etiquetados con `estado: "por_vencer"` y `estado: "vencido"`. | **PASS** — Etiqueta ambos estados según regla de negocio. |

---

## 2. Pruebas Unitarias — Frontend (`tests/unit/frontend.unit.test.jsx`)
*Entorno: Vitest + `jsdom` + React Testing Library sobre unidades aisladas (`RoleGuard`, `PageHeader`, `api`, `AuthContext`, `theme`).*

| ID | Req. | Objetivo del Caso | Entradas | Salida Esperada | Resultado Obtenido |
|---|---|---|---|---|---|
| **CP-UNIT-FE-01** | RF-02 / RF-06 | `RequireAuth` bloquea rutas privadas sin sesión y permite acceso con token | Render de `<RequireAuth>` con `token = null` vs. `token = "jwt-valido"` | Sin token redirige a `/login`; con token renderiza el componente hijo protegido. | **PASS** — Redirige sin sesión y renderiza con token. |
| **CP-UNIT-FE-02** | RF-06 | `RequireAdmin` restringe vistas exclusivas al rol `"administrador"` | Render de `<RequireAdmin>` con `role = "editor"` vs. `role = "administrador"` | Con `"editor"` muestra `"No autorizado (solo administrador)."`; con `"administrador"` muestra contenido. | **PASS** — Filtra visualización según prop `role`. |
| **CP-UNIT-FE-03** | RNF-02 | `PageHeader` renderiza encabezado semántico y acciones asociadas | `<PageHeader title="Gestión de Clientes" actions={<button>Nuevo</button>} />` | Renderiza título visible en encabezado `h5` y botón de acción interactivo. | **PASS** — Renderiza título y acciones correctamente. |
| **CP-UNIT-FE-04** | RF-02 | Interceptor Axios adjunta `Bearer token` en rutas privadas y lo omite en login | `localStorage.token = "abc"` → request a `/clientes` vs. `/autenticacion/login` | `/clientes` lleva header `Authorization: Bearer abc`; `/autenticacion/login` no envía token previo. | **PASS** — Inyecta y omite cabecera según ruta. |
| **CP-UNIT-FE-05** | RSEC-03 | Impedir asignación por defecto de rol `"administrador"` en cliente y limpiar rol en `logout()` | `login()` con JWT sin claim de rol (y `localStorage` limpio), seguido de `logout()` | El usuario no debe recibir rol `"administrador"` por defecto sin respaldo del JWT, y `logout()` debe eliminar `localStorage["role"]`. | **FAIL (Hallazgo A01/A07)** — `AuthContext.jsx` asigna `"administrador"` por defecto y `logout()` deja `"role"` persistente en `localStorage`. |
| **CP-UNIT-FE-06** | RNF-02 / RNORM-03 | Validar paleta hexadecimal y tamaño tipográfico apto para adulto mayor en `theme.js` | Inspección de objeto `theme` (`palette.background.default` y `typography.fontSize`) | Color hex válido de 6 dígitos (`#RRGGBB`) y fuente base $\ge 16\text{ px}$ para lectura de adultos mayores. | **FAIL (Hallazgo Usabilidad)** — `background.default` tiene valor inválido `"#fffff"` (5 dígitos) y `fontSize: 14` con nota de reducción a `12px`. |

---

## 3. Pruebas de Integración — Backend + PostgreSQL (`tests/integration/backend.api.integration.test.js`)
*Entorno: Peticiones HTTP reales contra contenedor `atlas-backend` (`:4450`) integrado con `atlas-postgres` (`:15432`), con limpieza automática post-ejecución.*

| ID | Req. | Objetivo del Caso | Entradas | Salida Esperada | Resultado Obtenido |
|---|---|---|---|---|---|
| **CP-INT-BE-01** | RF-01 | Disponibilidad integrada de API y contrato OpenAPI | `GET /` y `GET /openapi.json` | HTTP `200`, `{ name: "Atlas", status: "ok" }` y documento OpenAPI 3.x válido. | **PASS** — API y especificación OpenAPI operativas. |
| **CP-INT-BE-02** | RF-01 / RF-02 / RF-07 | Flujo completo: registro Empresa+Admin → Login JWT → Trazabilidad en BD | `POST /empresas` (`{ usuario, empresa }`) seguido de `POST /autenticacion/login` | `201` creando usuario, empresa y vínculo admin; `200` en login con JWT (`usuarioId`, `empresaId`) y fila `LOGIN` en tabla `auditoria`. | **PASS** — Persistencia multi-tabla, emisión JWT y auditoría verificadas. |
| **CP-INT-BE-03** | RF-02 | Rechazo de autenticación integrada con contraseña incorrecta | `POST /autenticacion/login` con usuario real y `password: "clave-erronea"` | HTTP `401`, `{ error: "Credenciales inválidas" }`, sin emitir token. | **PASS** — Rechaza credenciales inválidas con `401`. |
| **CP-INT-BE-04** | RF-03 / RSEC-01 | Aislamiento multi-tenant real entre Empresa A y Empresa B en módulo Clientes | Crear Cliente A (token Empresa A) y Cliente B (token Empresa B); consultar `GET /clientes`, `/clientes/search` y `/clientes/:idB` con token Empresa A | Empresa A solo visualiza Cliente A en listado/búsqueda y recibe `404` al consultar `idB`. | **PASS** — Módulo `/clientes` aísla correctamente por `empresa_id`. |
| **CP-INT-BE-05** | RF-04 / RF-05 | Persistencia binaria de contrato PDF en PostgreSQL y agregación en Dashboard | `POST /contratos` (`multipart/form-data` con PDF `%PDF-1.4`) → `GET /contratos/:id/file` → `GET /contratos/dashboard` | `201` al crear; `200` `application/pdf` devolviendo bytes íntegros desde `documentos_contrato`; contadores actualizados en dashboard. | **PASS** — Almacenamiento `bytea`, descarga PDF y métricas funcionan integrados. |

---

## 4. Pruebas de Integración — Frontend + Router + Context + API (`tests/integration/frontend.integration.test.jsx`)
*Entorno: Integración de vistas reales (`Login.jsx`, `ContratoDetalle.jsx`) con `AuthProvider`, `MemoryRouter`, `RequireAuth` e instancia Axios `api.jsx`.*

| ID | Req. | Objetivo del Caso | Entradas | Salida Esperada | Resultado Obtenido |
|---|---|---|---|---|---|
| **CP-INT-FE-01** | RF-02 | Inicio de sesión extremo a extremo desde formulario `Login` hasta ruta protegida `/home` | Completar `nombre_usuario` y `password`, click en `"Entrar"` con respuesta JWT `{ usuarioId: 10, empresaId: 2 }` | Envía `POST /autenticacion/login`, decodifica JWT en `localStorage["user"]`, guarda `token` y navega a `/home`. | **PASS** — Flujo completo de autenticación y ruteo exitoso. |
| **CP-INT-FE-02** | RF-02 | Manejo integrado de credenciales rechazadas (`401`) en formulario `Login` | Submit en `Login.jsx` cuando `api.post` responde HTTP `401` | Permanece en `/login` y `localStorage.getItem("token")` se mantiene en `null`. | **PASS** — Bloquea acceso y mantiene sesión limpia. |
| **CP-INT-FE-03** | RF-04 | Carga e integración de vista `ContratoDetalle` con cliente HTTP y parámetros de ruta | Navegar a `/contratos/55` autenticado; mock de `GET /contratos/55` | Renderiza título, fechas, descripción y enlace de descarga `/contratos/55/file`. | **PASS** — Integra router, contexto y datos del contrato. |
| **CP-INT-FE-04** | RSEC-02 / A07 | No exponer credenciales válidas por defecto en la pantalla pública de Login | Click en botón público `"Guía inicial"` dentro de `/login` sin sesión iniciada | La guía de ayuda pública jamás debe mostrar usuarios y contraseñas reales (`admin/admin`, `editor/editor`). | **PASS en DOM inicial / Hallazgo Visual UI Confirmado** — Verificado visualmente en navegador real (`01-login-credenciales-expuestas.png`): el diálogo muestra tabla con `admin/admin` y `editor/editor`. |

---

## 5. Pruebas Dinámicas de Seguridad — OWASP Top 10 (`tests/security/owasp.security.test.js`)
*Entorno: Pruebas de intrusión controlada (DAST/API) contra `atlas-backend` (`:4450`) y verificación en `atlas-postgres` (`:15432`).*

| ID | Req. / OWASP | Objetivo del Caso | Entradas | Salida Esperada | Resultado Obtenido |
|---|---|---|---|---|---|
| **CP-SEC-01** | RSEC-01 / A01 | Bloquear acceso anónimo (IDOR) a datos de usuarios por ID | `GET /usuarios/1` sin cabecera `Authorization` | HTTP `401` o `403` sin exponer correo ni usuario. | **FAIL (Vulnerabilidad Crítica A01)** — Responde `200 OK` filtrando datos del usuario. |
| **CP-SEC-02** | RSEC-01 / RNORM-01 / A01 | Bloquear descarga anónima de documentos contractuales confidenciales (IDOR) | `GET /contratos/:id/file` sin token JWT | HTTP `401` o `403`, impidiendo fuga del PDF almacenado. | **FAIL (Vulnerabilidad Crítica A01)** — Responde `200 OK` entregando el PDF confidencial a cualquier anónimo. |
| **CP-SEC-03** | RSEC-06 / RNORM-02 / A01 | Impedir lectura anónima e inyección de registros falsos en bitácora de auditoría | `GET /auditoria` y `POST /auditoria` (`{ accion: "FAKE_LOG" }`) sin JWT | HTTP `401` o `403` en lectura y escritura. | **FAIL (Vulnerabilidad Alta A01/A09)** — Permite volcar toda la auditoría (`200`) e inyectar logs falsos (`201`). |
| **CP-SEC-04** | RSEC-01 / A01 | Impedir enumeración anónima de empresas y catálogo de roles | `GET /empresas` y `GET /roles` sin JWT | HTTP `401` o `403`. | **FAIL (Vulnerabilidad Alta A01)** — Ambos endpoints responden `200 OK` públicamente. |
| **CP-SEC-05** | RSEC-01 / A01 | Proteger vínculos de privilegios `/empresa-usuarios/:id` frente a acceso sin token | `GET /empresa-usuarios/1` sin JWT | HTTP `401` o `403`. | **FAIL (Vulnerabilidad Crítica A01)** — Responde `200 OK` (y `PUT`/`DELETE` carecen de autenticación). |
| **CP-SEC-06** | RSEC-02 / A02 | Verificar almacenamiento de contraseñas con hash criptográfico fuerte en PostgreSQL | Consulta de columna `contrasena_hash` en tabla `usuarios` tras registro | Valor distinto a la clave en claro y formato hash (`$2a$`/`$2b$`/`$argon2`). | **FAIL (Vulnerabilidad Crítica A02)** — `contrasena_hash` almacena la contraseña exactamente en texto plano. |
| **CP-SEC-07** | RSEC-05 / A04-A05 | Rechazar carga de archivos maliciosos no-PDF (`.html` con `<script>`) en contratos | `POST /contratos` adjuntando `exploit.html` (`text/html`, `<script>alert(1)</script>`) | HTTP `400` o `415 Unsupported Media Type`. | **FAIL (Vulnerabilidad Alta A04/A05)** — Responde `201 Created` almacenando payload HTML/XSS en BD. |
| **CP-SEC-08** | RSEC-04 / A05 | Verificar cabeceras de seguridad HTTP, CORS restringido y ocultamiento de errores SQL | Petición con `Origin: https://evil.attacker.tld` y payload que provoca error de clave foránea | Sin `Access-Control-Allow-Origin: *`, presencia de `X-Content-Type-Options: nosniff` y sin detalles internos SQL en `glosa`. | **FAIL (Vulnerabilidad Media/Alta A05)** — CORS abierto (`*`), sin headers `helmet` y `glosa` filtra error crudo de PostgreSQL. |

---

## 6. Pruebas No Funcionales — Rendimiento y Accesibilidad Adulto Mayor (`tests/nonfunctional/performance-and-a11y.test.jsx`)

| ID | Req. | Objetivo del Caso | Entradas | Salida Esperada | Resultado Obtenido |
|---|---|---|---|---|---|
| **CP-REND-01** | RNF-01 | Tiempo de respuesta del endpoint base `GET /` bajo umbral SLA | `GET http://localhost:4450/` midiendo `performance.now()` | HTTP `200` en **$< 1.000\text{ ms}$**. | **PASS** — Responde en pocos milisegundos ($< 100\text{ ms}$). |
| **CP-REND-02** | RNF-01 | Tiempo de respuesta de `POST /autenticacion/login` bajo umbral SLA | `POST /autenticacion/login` midiendo latencia total | Respuesta en **$< 1.000\text{ ms}$**. | **FAIL (Defecto Rendimiento)** — Demora $> 4.000\text{ ms}$ por `delay(4000)` en `auth.js:17`. |
| **CP-REND-03** | RNF-01 | Tiempo de respuesta de listado `GET /clientes` bajo umbral SLA | `GET /clientes` midiendo latencia total | Respuesta en **$< 1.000\text{ ms}$**. | **FAIL (Defecto Rendimiento)** — Demora $> 4.000\text{ ms}$ por `delay(4000)` en `clients.js:131`. |
| **CP-ACC-01** | RNF-02 / RNORM-03 | Auditoría automatizada WCAG 2.1 AA con `axe-core` en vista `Login` | Render de `<Login />` evaluado con `axe.run()` (etiquetas, roles ARIA, textos alternativos) | `0` violaciones estructurales WCAG 2.1 A/AA en `axe-core`. | **PASS** — Inputs asociados con `label htmlFor`, imágenes con `alt` y botones accesibles. |
| **CP-ACC-02** | RNF-02 / RNORM-03 | Prevención de errores para adulto mayor: exigir confirmación antes de eliminar contrato | Click en botón `"Eliminar"` dentro de `<ContratoDetalle />` con rol administrador | Debe invocar diálogo de confirmación (`Dialog` o `window.confirm`) antes de llamar a `DELETE /contratos/:id`. | **FAIL (Defecto Usabilidad Adulto Mayor)** — Ejecuta `DELETE` inmediato al primer clic sin confirmación. |

---

## 7. Análisis Estático y Composición de Dependencias (`tests/scripts/run-static-analysis.mjs`)

| ID | Req. | Objetivo del Caso | Entradas | Salida Esperada | Resultado Obtenido |
|---|---|---|---|---|---|
| **CP-EST-01** | RSEC-02 / RSEC-04 | Análisis estático de código (ESLint + `eslint-plugin-security` + `jsx-a11y`) en Backend y Frontend | Código fuente en `BACKEND/src/**/*.js` y `FRONTEND/src/**/*.{js,jsx}` | `0` errores críticos de linting o reglas de seguridad estática. | **Ejecutado (Con Hallazgos)** — Reporte detallado en `tests/reports/static-analysis.json`. |
| **CP-EST-02** | RSEC-02 / RNF-01 | Escaneo estático SAST de patrones inseguros y antipatrones de calidad | Búsqueda AST/regex sobre `BACKEND/src` y `FRONTEND/src` | `0` credenciales hardcodeadas, `0` secretos JWT débiles y `0` retardos artificiales `delay(4000)`. | **FAIL (Hallazgos SAST)** — Detecta password `alone15` (`db.js:6`), 9 ocurrencias de `JWT_SECRET || "inseguro"`, 4 `delay(4000)` y hex inválido `#fffff`. |
| **CP-EST-03** | RSEC-04 | Auditoría SCA de vulnerabilidades conocidas (CVE) en dependencias NPM | `npm audit --package-lock-only --json` sobre `BACKEND` y `FRONTEND` | `0` vulnerabilidades Críticas o Altas en librerías de terceros (ej. `multer`, `express`, `vite`). | **Ejecutado** — Conteo exacto de CVEs por severidad registrado en `tests/reports/static-analysis.json`. |
