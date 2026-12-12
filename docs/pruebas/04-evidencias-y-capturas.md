# Resultados, Evidencias y Capturas de Pruebas Efectuadas — Sistema Atlas (Punto 6)

Consolidado de evidencias técnicas, métricas obtenidas, artefactos de reporte y capturas reales de las pruebas ejecutadas sobre el **Sistema de Gestión Atlas** en la rama `feat/pruebasatlas`, cumpliendo la restricción estricta de **0 modificaciones al código fuente de `BACKEND/` y `FRONTEND/`**.

---

## 1. Síntesis Ejecutiva de Resultados y Dictamen de Calidad

| Dimensión Evaluada | Métrica Obtenida | Umbral de Aceptación | Estado |
|---|---|---|---|
| **Pruebas Unitarias (Backend + Frontend)** | `12 / 14` aprobadas (`8/8` Backend, `4/6` Frontend) | `100%` aprobadas | **NO CUMPLE** (2 defectos en `AuthContext.jsx` y `theme.js`) |
| **Pruebas de Integración (API+BD y UI+Router)** | `9 / 9` aprobadas (`5/5` Backend+PG, `4/4` Frontend) | `100%` aprobadas | **CUMPLE** flujos funcionales base y multi-tenant en `/clientes` |
| **Seguridad Dinámica (OWASP Top 10)** | `0 / 8` controles aprobados (`8` vulnerabilidades activas) | `0` vulnerabilidades Críticas/Altas | **RECHAZADO (Crítico)** — IDOR en usuarios/PDFs, claves en texto plano, auditoría expuesta y upload sin filtro |
| **Desempeño (SLA `< 1.000 ms`)** | `1 / 3` aprobadas (`/` en `82 ms`; `login` en `4.050 ms`, `clientes` en `4.017 ms`) | `< 1.000 ms` en todos los endpoints | **NO CUMPLE** (`delay(4000)` artificial en 4 rutas) |
| **Accesibilidad y Usabilidad Adulto Mayor** | `1 / 2` aprobadas (`axe-core` WCAG `0` violaciones; `Eliminar` sin confirmación) | `0` fallos WCAG + prevención de errores | **OBSERVADO** (falta diálogo de confirmación destructiva y hex `#fffff`) |
| **Análisis Estático (SAST + ESLint + SCA)** | `58` hallazgos SAST (`9` Críticos), `17` alertas ESLint, `33` CVEs (`2` Críticos, `22` Altos) | `0` hallazgos Críticos/Altos | **RECHAZADO (Crítico)** |

> **Dictamen QA de la iteración:** El sistema cumple sus flujos funcionales principales de integración (registro multi-tabla, autenticación JWT, aislamiento por empresa en `/clientes` y persistencia binaria de contratos PDF), pero **NO es apto para paso a producción** hasta remediar las vulnerabilidades críticas OWASP A01/A02/A05, eliminar los retardos bloqueantes de `4.000 ms`, actualizar dependencias vulnerables (`multer` 1.x) e incorporar confirmación en acciones destructivas para adultos mayores.

---

## 2. Evidencias Visuales y Capturas de Pruebas Efectuadas

Todas las capturas oficiales se encuentran respaldadas en `docs/pruebas/evidencias/`:

### Evidencia 1 — Divulgación pública de credenciales predeterminadas en Login (`OWASP A07`)
- **Archivo:** [`evidencias/01-login-credenciales-expuestas.png`](./evidencias/01-login-credenciales-expuestas.png)
- **Prueba asociada:** `CP-INT-FE-04` (`http://localhost:3350/login`)
- **Hallazgo demostrado:** Cualquier visitante sin sesión puede abrir el botón `"Guía inicial"` en la pantalla pública de inicio de sesión y obtener usuarios y contraseñas reales (`admin / admin` y `editor / editor`).

![Evidencia 1 - Credenciales expuestas en modal público de Login](./evidencias/01-login-credenciales-expuestas.png)

---

### Evidencia 2 — Flujo integrado de Autenticación, Dashboard y Métricas Empresariales
- **Archivo:** [`evidencias/02-home-dashboard-metricas.png`](./evidencias/02-home-dashboard-metricas.png)
- **Pruebas asociadas:** `CP-INT-BE-02`, `CP-INT-BE-05`, `CP-INT-FE-01`, `CP-UNIT-FE-05` (`http://localhost:3350/home`)
- **Evidencia demostrada:** Integración funcional completa Frontend ↔ Backend ↔ PostgreSQL tras inicio de sesión, cargando métricas reales por empresa (`Usuarios de la Empresa`, `Clientes Creados`, contratos próximos a vencer) y renderizando navegación protegida con rol `Administrador`.

![Evidencia 2 - Dashboard autenticado y métricas integradas](./evidencias/02-home-dashboard-metricas.png)

---

### Evidencia 3 — Exposición pública de contrato OpenAPI / Swagger UI y rutas sin candado JWT (`OWASP A05`)
- **Archivo:** [`evidencias/03-swagger-api-endpoints-expuestos.png`](./evidencias/03-swagger-api-endpoints-expuestos.png)
- **Pruebas asociadas:** `CP-INT-BE-01`, `CP-SEC-01`, `CP-SEC-08` (`http://localhost:4450/docs/`)
- **Hallazgo demostrado:** La documentación interactiva Swagger UI está expuesta sin autenticación en entorno productivo (`NODE_ENV=production`) y evidencia visualmente qué endpoints carecen de esquema de seguridad Bearer (`POST /usuarios`, `GET/PUT/DELETE /usuarios/{id}`, `POST /contratos`, etc.).

![Evidencia 3 - Swagger UI expuesto y endpoints sin protección JWT](./evidencias/03-swagger-api-endpoints-expuestos.png)

---

### Evidencia 4 — Volcado anónimo de la bitácora de auditoría sin Token Bearer (`OWASP A01 / A09`)
- **Archivo:** [`evidencias/04-vulnerabilidad-auditoria-sin-token.png`](./evidencias/04-vulnerabilidad-auditoria-sin-token.png)
- **Prueba asociada:** `CP-SEC-03` (`GET http://localhost:4450/auditoria`)
- **Hallazgo demostrado:** Al consultar directamente `http://localhost:4450/auditoria` desde un navegador sin cabecera `Authorization`, la API responde `200 OK` exponiendo en JSON los eventos de auditoría de los usuarios del sistema.

![Evidencia 4 - Acceso sin autenticación a registros de auditoría](./evidencias/04-vulnerabilidad-auditoria-sin-token.png)

---

### Evidencia 5 — Tablero HTML de Ejecución Automatizada (Vitest + SAST + ESLint + SCA)
- **Archivo:** [`evidencias/05-dashboard-html-resultados-qa.png`](./evidencias/05-dashboard-html-resultados-qa.png)
- **Reporte fuente:** [`../../tests/reports/atlas-qa-dashboard.html`](../../tests/reports/atlas-qa-dashboard.html)
- **Evidencia demostrada:** Ejecución consolidada de los **36 casos dinámicos/unitarios en Vitest 3** (`23 PASS` y `13 FAIL` normativos), los **58 hallazgos SAST / 17 alertas ESLint** y las **33 vulnerabilidades CVE de dependencias (`npm audit`)**, confirmando `0` modificaciones en `BACKEND/` y `FRONTEND/`.

![Evidencia 5 - Dashboard HTML consolidado de pruebas QA y Seguridad](./evidencias/05-dashboard-html-resultados-qa.png)

---

## 3. Índice de Reportes Técnicos y Logs Respaldados

| Artefacto | Ruta en el Repositorio | Contenido |
|---|---|---|
| **Plan de Pruebas (Punto 3)** | `docs/pruebas/01-plan-de-pruebas.md` | Requerimientos, estrategia basada en riesgos, tipos de prueba, criterios de aceptación y herramientas. |
| **Diseño de Casos (Punto 4)** | `docs/pruebas/02-diseno-casos-de-prueba.md` | 39 casos detallados con entradas, salidas esperadas y resultados obtenidos. |
| **Registro de Ejecución (Punto 5)** | `docs/pruebas/03-ejecucion-y-resultados.md` | Métricas por suite, tabla de defectos con `archivo:línea` y comandos reproducibles. |
| **Dashboard HTML Interactivo** | `tests/reports/atlas-qa-dashboard.html` | Panel visual autocontenido con KPIs, detalle por caso, SAST y `npm audit`. |
| **Resultados JSON Vitest** | `tests/reports/vitest-results.json` | Salida estructurada completa con tiempos exactos y trazas de aserción. |
| **Reporte JUnit XML** | `tests/reports/vitest-junit.xml` | Formato estándar integrable en pipelines CI/CD. |
| **Reporte JSON Estático (SAST/SCA)** | `tests/reports/static-analysis.json` | Detalle completo de ESLint, patrones SAST (`archivo:línea`) y CVEs de `npm audit`. |
