# Ejecución de Pruebas y Registro de Resultados — Iteración Actual (Punto 5)

Documento de registro formal de la ejecución automatizada de pruebas realizada sobre la rama `feat/pruebasatlas` contra el **Sistema de Gestión Atlas**, manteniendo **0 modificaciones** sobre `BACKEND/` y `FRONTEND/`.

---

## 1. Entorno y Comandos Aplicados

- **Entorno bajo prueba (Docker Compose):**
  - `atlas-postgres` (`postgres:15-alpine`, puerto `15432`, estado `healthy`)
  - `atlas-backend` (Node.js / Express, puerto `4450`, estado `Up`)
  - `atlas-frontend` (React 19 / Nginx, puerto `3350`, estado `Up`)
- **Motor de ejecución:** Node.js `v22.19.0`, Vitest `v3.2.7` (6 proyectos aislados en `tests/vitest.config.mjs`), ESLint `v9.39.5` y `npm audit`.
- **Comandos reproducibles de ejecución:**
  ```powershell
  cd tests
  npm test               # Ejecuta las 6 suites (Unitarias, Integración, Seguridad OWASP y No Funcionales)
  npm run audit:static   # Ejecuta ESLint + SAST de patrones + npm audit (SCA) en modo solo lectura
  npm run report:html    # Genera el tablero visual HTML en tests/reports/atlas-qa-dashboard.html
  ```

---

## 2. Resumen Cuantitativo de la Iteración

### 2.1 Ejecución Dinámica y Unitaria (Vitest — 36 Casos Automatizados)

| Proyecto Vitest | Archivo de Suite | Total Casos | Aprobados (`PASS`) | Fallidos (`FAIL` — Defecto/Vuln.) | Interpretación QA |
|---|---|---:|---:|---:|---|
| `unit-backend` | `tests/unit/backend.unit.test.js` | 8 | **8** | 0 | Rutas aisladas que sí validan token (`GET /usuarios`) y campos (`POST /empresa-usuarios`) cumplen su lógica local. |
| `unit-frontend` | `tests/unit/frontend.unit.test.jsx` | 6 | **4** | **2** | Guardias e interceptores operan bien, pero se detecta escalamiento a `"administrador"` en `AuthContext.jsx` y color hex inválido `#fffff` en `theme.js`. |
| `integration-backend` | `tests/integration/backend.api.integration.test.js` | 5 | **5** | 0 | Flujos integrados API + PostgreSQL (registro, login JWT, aislamiento multi-empresa en `/clientes` y persistencia PDF `bytea`) funcionan correctamente. |
| `integration-frontend` | `tests/integration/frontend.integration.test.jsx` | 4 | **3** | **1** | Login E2E y detalle de contrato integran bien, pero el modal público `"Guía inicial"` divulga credenciales reales (`admin/admin`, `editor/editor`). |
| `security-owasp` | `tests/security/owasp.security.test.js` | 8 | 0 | **8** | Se confirman 8 brechas críticas/altas OWASP Top 10 (IDOR usuarios/PDF contratos, auditoría pública, claves en texto plano, upload HTML/XSS, CORS `*` y fuga SQL). |
| `nonfunctional` | `tests/nonfunctional/performance-and-a11y.test.jsx` | 5 | **2** | **3** | Salud base (`<100 ms`) y etiquetas WCAG `axe-core` aprueban, pero `login` y `clientes` exceden 4.000 ms (`delay(4000)`) y eliminar contrato no pide confirmación al adulto mayor. |
| **TOTAL VITEST** | **6 suites automatizadas** | **36** | **22 (61,1%)** | **14 (38,9%)** | **22 controles conformes y 14 defectos/vulnerabilidades demostrados con evidencia reproducible.** |

---

### 2.2 Ejecución de Análisis Estático (SAST, Linting y SCA — 3 Evaluaciones)

| ID | Herramienta / Técnica | Alcance Analizado | Resultado Registrado |
|---|---|---|---|
| **CP-EST-01** | **ESLint 9** (`@eslint/js`, `security`, `react-hooks`, `jsx-a11y`) | `BACKEND/src` (11 archivos) y `FRONTEND/src` (29 archivos) | **Backend:** 0 errores de sintaxis, 4 advertencias.<br>**Frontend:** 3 errores y 10 advertencias de calidad/hooks/accesibilidad. |
| **CP-EST-02** | **Escáner SAST de Patrones Inseguros** | 40 archivos fuente (`BACKEND/src` + `FRONTEND/src`) | **58 hallazgos estáticos:** **9 Críticos** (`JWT_SECRET \|\| "inseguro"` en 9 rutas y password DB `alone15` en `db.js:6`), **8 Altos** (`multer.memoryStorage()` sin límites/filtro, `cors()` abierto, `localStorage` rol/token), **40 Medios** (fugas `glosa: err.message` y 4 `delay(4000)`) y **1 Bajo** (`#fffff` en `theme.js:7`). |
| **CP-EST-03** | **`npm audit --package-lock-only` (SCA)** | `BACKEND/package-lock.json` y `FRONTEND/package-lock.json` | **Backend:** **10 vulnerabilidades CVE** (1 Crítica, 7 Altas, 2 Moderadas — destaca `multer 1.4.5-lts.1`).<br>**Frontend:** **23 vulnerabilidades CVE** (1 Crítica, 15 Altas, 6 Moderadas, 1 Baja). |

---

## 3. Registro Detallado de Defectos y Vulnerabilidades Detectadas en la Iteración

| Código Hallazgo | Caso(s) que lo detectan | Severidad | Ubicación Exacta (`archivo:línea`) | Descripción del Resultado Obtenido |
|---|---|---|---|---|
| **DEF-SEC-01** | `CP-SEC-01` | **Crítica** | `BACKEND/src/routes/users.js:22,74,93,123` | `POST`, `GET /:id`, `PUT /:id` y `DELETE /:id` en `/usuarios` carecen de autenticación JWT: un atacante anónimo obtiene `200 OK` con PII o sobrescribe contraseñas. |
| **DEF-SEC-02** | `CP-SEC-02` | **Crítica** | `BACKEND/src/routes/contracts.js:29,275,413,435` | IDOR y fuga documental: `GET /contratos/:id/file` entrega el PDF confidencial (`200 OK`, `application/pdf`) sin exigir token ni validar `empresa_id`. |
| **DEF-SEC-03** | `CP-SEC-03` | **Alta** | `BACKEND/src/routes/audit.js:20,37` | `GET /auditoria` vuelca públicamente la bitácora completa de todas las empresas (`200 OK`) y `POST /auditoria` permite insertar eventos sin sesión. |
| **DEF-SEC-04** | `CP-SEC-04`, `CP-SEC-05` | **Crítica** | `empresas.js:93-189`, `roles.js:20-98`, `empresa_usuarios.js:133-208` | Enumeración y manipulación sin autenticación de empresas, roles y vínculos `empresa_usuarios` (permite escalamiento vertical a `rol_id = 1`). |
| **DEF-SEC-05** | `CP-SEC-06`, `CP-EST-02` | **Crítica** | `BACKEND/src/routes/auth.js:7,26`, `BACKEND/src/db.js:6` | Contraseñas almacenadas y comparadas en texto plano (`contrasena_hash === password`), secreto JWT fallback `"inseguro"` y credencial `alone15` en código. |
| **DEF-SEC-06** | `CP-SEC-07` | **Alta** | `BACKEND/src/routes/contracts.js:14-15,29` | `multer.memoryStorage()` sin `fileFilter` ni `limits.fileSize` acepta archivos `.html` con `<script>` (`201 Created`) exponiendo XSS almacenado y DoS por memoria. |
| **DEF-SEC-07** | `CP-SEC-08` | **Alta** | `BACKEND/src/app.js:22`, `routes/*.js` | `Access-Control-Allow-Origin: *` global, ausencia de `X-Content-Type-Options: nosniff` (`helmet`) y exposición de errores internos PostgreSQL en `glosa`. |
| **DEF-SEC-08** | `CP-UNIT-FE-05`, `CP-INT-FE-04` | **Alta** | `FRONTEND/src/context/AuthContext.jsx:15,52,60`, `Login.jsx:174-182` | Rol por defecto `"administrador"` en `localStorage` no respaldado por el JWT (y no limpiado en `logout()`), más credenciales `admin/admin` publicadas en modal de Login. |
| **DEF-REND-01** | `CP-REND-02`, `CP-REND-03`, `CP-EST-02` | **Media** | `auth.js:17`, `clients.js:131`, `contracts.js:75`, `metricas.js:39` | `await delay(4000)` degrada artificialmente la latencia a $> 4.020\text{ ms}$, cuadruplicando el umbral máximo aceptable de $1.000\text{ ms}$. |
| **DEF-USAB-01** | `CP-UNIT-FE-06`, `CP-ACC-02` | **Media** | `FRONTEND/src/theme.js:7,11`, `ContratoDetalle.jsx:24-29` | Color de fondo inválido `"#fffff"` (5 dígitos), nota de reducción tipográfica y eliminación inmediata de contratos sin diálogo de confirmación para adultos mayores. |

---

## 4. Artefactos Generados por la Ejecución

- Reporte estructurado JSON de Vitest: `tests/reports/vitest-results.json`
- Reporte estándar CI JUnit XML: `tests/reports/vitest-junit.xml`
- Reporte consolidado SAST + ESLint + SCA: `tests/reports/static-analysis.json`
- Log completo de consola Vitest y análisis estático: `tests/reports/vitest-console.log` y `tests/reports/static-console.log`
- Dashboard visual interactivo HTML: `tests/reports/atlas-qa-dashboard.html`
