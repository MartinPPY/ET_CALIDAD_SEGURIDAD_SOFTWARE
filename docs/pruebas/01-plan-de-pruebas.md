# Plan de Pruebas Ajustado — Sistema de Gestión Atlas (ISY1102)

**Proyecto:** Sistema de Gestión Atlas (Caso A)  
**Asignatura:** ISY1102 — Calidad y Seguridad en el Desarrollo de Software  
**Rama de trabajo:** `feat/pruebasatlas`  
**Restricción operativa:** Evaluación sobre código congelado (*prohibido modificar el código fuente de `BACKEND/` y `FRONTEND/`*). Toda la instrumentación, pruebas automatizadas y evidencias residen de forma aislada en `tests/` y `docs/pruebas/`.

---

## 1. Identificación de Requerimientos a Evaluar

A partir del enunciado del Caso A (`README.md`) y la inspección arquitectónica del sistema, se establecen los siguientes requerimientos base contra los cuales se contrasta el software:

### 1.1 Requerimientos Funcionales (RF)
| ID | Requerimiento Funcional | Módulo / Endpoint asociado |
|---|---|---|
| **RF-01** | Registro de nuevas empresas junto a su usuario administrador inicial y asignación de rol administrador (`rol_id = 1`). | `POST /empresas`, `Register.jsx` |
| **RF-02** | Autenticación de usuarios registrados mediante credenciales válidas, emitiendo un token JWT con contexto de usuario y empresa (`usuarioId`, `empresaId`, `empresaUsuarioId`). | `POST /autenticacion/login`, `AuthContext.jsx`, `Login.jsx` |
| **RF-03** | Gestión CRUD y búsqueda por nombre (`ILIKE`) de clientes, aislando estrictamente los registros según la empresa (`empresa_id`) del usuario autenticado. | `GET/POST/PUT/DELETE /clientes`, `GET /clientes/search` |
| **RF-04** | Gestión de contratos asociados a clientes de la empresa, incluyendo carga y descarga de documentos respaldatorios en PDF (`bytea` en `documentos_contrato`). | `GET/POST/PUT/DELETE /contratos`, `GET /contratos/:id/file` |
| **RF-05** | Clasificación automática de contratos próximos a vencer (0 a 30 días, `por_vencer`) y vencidos (`vencido`), junto con métricas agregadas del dashboard empresarial. | `GET /contratos/estados`, `GET /contratos/dashboard`, `GET /metricas` |
| **RF-06** | Administración de usuarios internos y sus roles dentro de la empresa (`administrador` vs. otros perfiles), restringiendo vistas administrativas en el cliente. | `/usuarios`, `/empresa-usuarios`, `/roles`, `RoleGuard.jsx` |
| **RF-07** | Registro y consulta de trazabilidad en bitácora de auditoría para acciones sensibles (inicio de sesión, creación, edición y eliminación de registros). | `GET/POST /auditoria`, `AuditoriaList.jsx` |

### 1.2 Requerimientos No Funcionales (RNF)
| ID | Categoría (ISO/IEC 25010) | Especificación y Umbral |
|---|---|---|
| **RNF-01** | Eficiencia de desempeño | Los endpoints REST de uso frecuente (`login`, `clientes`, `contratos`, `metricas`) deben responder en **< 1.000 ms** en entorno local Dockerizado. |
| **RNF-02** | Usabilidad y Accesibilidad (Adulto Mayor) | Interfaz legible, accesible desde desktop/tablet/móvil y apta para **adultos mayores**: tamaño tipográfico base adecuado ($\ge 14\text{--}16\text{ px}$ sin reducciones forzadas), contraste válido, etiquetas semánticas accesibles (WCAG 2.1 AA) y confirmación previa ante acciones destructivas (eliminación). |
| **RNF-03** | Fiabilidad / Integridad transaccional | Las operaciones multi-tabla (ej. registro simultáneo de usuario + empresa + vínculo) deben ser atómicas (`BEGIN/COMMIT/ROLLBACK`) y validar entradas devolviendo `400 Bad Request` ante datos incompletos en lugar de `500 Internal Server Error`. |

### 1.3 Requerimientos de Seguridad (RSEC — OWASP Top 10:2021)
| ID | Control de Seguridad | Criterio Exigido |
|---|---|---|
| **RSEC-01** | Control de acceso y aislamiento multi-tenant (A01) | Todo endpoint que lea o modifique usuarios, empresas, contratos, documentos PDF, roles o auditoría debe exigir JWT válido (`401`) y verificar pertenencia a `empresa_id` y rol (`403`/`404`), impidiendo IDOR. |
| **RSEC-02** | Protección criptográfica de credenciales (A02) | Las contraseñas jamás deben almacenarse ni compararse en texto plano; requieren hash adaptativo (`bcrypt`/`argon2`) y secretos fuera del código fuente. |
| **RSEC-03** | Integridad de autorización en cliente y token (A01/A07) | El rol del usuario debe provenir de una fuente firmada/verificada por el servidor y limpiarse completamente al cerrar sesión (`logout`), sin confiar en valores manipulables en `localStorage`. |
| **RSEC-04** | Endurecimiento HTTP y manejo seguro de errores (A05) | Cabeceras de seguridad HTTP (`X-Content-Type-Options`, `X-Frame-Options` / CSP), política CORS restrictiva y respuestas de error que no filtren mensajes internos del motor SQL (`glosa`). |
| **RSEC-05** | Validación segura de archivos cargados (A04/A05) | La subida de contratos debe validar tipo MIME/extensión (`application/pdf`) y tamaño máximo permitido para prevenir almacenamiento de payloads maliciosos (HTML/SVG/XSS) o agotamiento de memoria (`memoryStorage`). |
| **RSEC-06** | Integridad e inmutabilidad de auditoría (A09) | La bitácora de auditoría no debe permitir lectura anónima inter-empresa ni inserción arbitraria de eventos falsos sin autenticación. |

### 1.4 Requerimientos Normativos y Estándares (RNORM)
- **RNORM-01 — Ley N° 19.628 y Ley N° 21.719 (Protección de Datos Personales en Chile):** Resguardo de confidencialidad de datos personales identificables y financieros almacenados en `clientes` (`rut`, `correo`, `telefono`, `nombre_banco`, `numero_cuenta`, `titular_cuenta`) y documentos contractuales en `documentos_contrato`.
- **RNORM-02 — ISO/IEC 27001 (Controles A.8 / A.9):** Control de acceso basado en roles, segregación de ambientes/secretos y trazabilidad confiable de auditoría.
- **RNORM-03 — ISO/IEC 25010 & WCAG 2.1 Nivel AA:** Calidad de producto software y accesibilidad web orientada a personas mayores.

---

## 2. Ajustes del Plan de Pruebas (Punto 3 de la Rúbrica)

### 2.1 Estrategia del Plan de Pruebas
Dado que el código fuente de `BACKEND` y `FRONTEND` se encuentra congelado por regla del encargo y presenta vulnerabilidades académicas deliberadas, se ajusta el plan hacia una **Estrategia de Pruebas Basada en Riesgos (*Risk-Based Testing*) en Suite Aislada (`tests/`)**:

1. **Aislamiento total del SUT (*System Under Test*):** Ningún archivo dentro de `BACKEND/` o `FRONTEND/` se edita. Los módulos se importan desde `tests/` para pruebas unitarias/componentes de caja blanca y se consumen vía HTTP (`http://localhost:4450` y `http://localhost:3350`) contra los contenedores Docker para pruebas dinámicas de integración, seguridad y rendimiento.
2. **Oráculo normativo ("Deber Ser"):** Cada caso de prueba automatizado evalúa en sus aserciones (`expect`) el **comportamiento esperado por el requerimiento de calidad o seguridad**. De este modo:
   - Un resultado **`PASS`** demuestra objetivamente que el control o funcionalidad cumple el estándar.
   - Un resultado **`FAIL`** constituye **evidencia automatizada reproducible de un defecto o vulnerabilidad activa** en esta iteración (por ejemplo, esperar `401 Unauthorized` en descarga anónima de contrato y recibir `200 OK` con el PDF).
3. **Limpieza e idempotencia:** Todas las pruebas de integración y seguridad que insertan datos temporales en PostgreSQL utilizan prefijos únicos por corrida y eliminan sus registros al finalizar (`afterAll`), preservando el estado base de la base de datos `atlas`.

### 2.2 Tipos de Pruebas a Efectuar

| Nivel / Tipo de Prueba | Enfoque | Alcance concreto en Atlas |
|---|---|---|
| **1. Pruebas Unitarias (Backend y Frontend)** | Caja blanca aislada con *mocks* / *stubs* (`vi.mock`, `supertest` en memoria, `jsdom`). | **Backend:** Validación aislada de rutas Express (`users.js`, `empresa_usuarios.js`, `contracts.js`, `clients.js`) simulando `pool.query` y JWT sin tocar PostgreSQL.<br>**Frontend:** Unidades `RoleGuard.jsx` (`RequireAuth`/`RequireAdmin`), `AuthContext.jsx` (login/logout/rol), interceptores Axios en `api.jsx` y configuración visual en `theme.js`. |
| **2. Pruebas de Integración (Backend + BD y Frontend + Router/API)** | Caja gris multi-capa. | **Backend + PostgreSQL:** Flujo completo registro empresa+usuario → login JWT → CRUD multi-tenant de clientes (`empresa A` vs `empresa B`) → carga/descarga binaria de PDF en `contratos` → dashboard/estados → auditoría.<br>**Frontend Integrado:** Flujo `Login.jsx` + `AuthProvider` + `MemoryRouter` + capa `api.jsx` + transición a ruta protegida, e integración de `ContratoDetalle.jsx`. |
| **3. Pruebas Dinámicas de Seguridad (DAST / API Security)** | Caja negra / gris orientada a OWASP Top 10. | Accesos sin token e IDOR en `/usuarios/:id`, `/contratos/:id`, `/contratos/:id/file`, `/empresas`, `/roles`, `/auditoria`, escalamiento en `/empresa-usuarios/:id`, subida de archivo ejecutable/HTML en `/contratos`, fuga de errores SQL en `glosa`, CORS comodín y cabeceras HTTP. |
| **4. Pruebas No Funcionales (Rendimiento y Accesibilidad Adulto Mayor)** | Medición de SLA temporal y auditoría DOM WCAG. | Medición de tiempos de respuesta HTTP frente al umbral de `< 1.000 ms` en endpoints con sospecha de cuello de botella (`login`, `clientes`, `contratos`, `metricas`) y evaluación automatizada `axe-core` + reglas de usabilidad para adultos mayores en vistas React. |
| **5. Análisis Estático (SAST y SCA)** | Inspección sin ejecución sobre código y árbol de dependencias. | Escaneo de reglas de calidad/seguridad con **ESLint 9 + `eslint-plugin-security` + `eslint-plugin-jsx-a11y`** sobre `BACKEND/src` y `FRONTEND/src`, detección estática de secretos/patrones inseguros y auditoría de vulnerabilidades CVE con **`npm audit --package-lock-only`**. |

### 2.3 Criterios de Aceptación, Suspensión y Salida

- **Criterios de entrada:** Contenedores `atlas-postgres` (`15432`), `atlas-backend` (`4450`) y `atlas-frontend` (`3350`) operativos y saludables; suite aislada instalada en `tests/`.
- **Criterios de aceptación del producto (umbral de liberación a producción):**
  1. **Funcionalidad e Integración:** $100\%$ de los casos funcionales críticos (`RF-01` a `RF-07`) aprobados.
  2. **Seguridad:** $0$ vulnerabilidades abiertas de severidad **Crítica** o **Alta** (OWASP A01/A02/A05 y CVEs críticos en dependencias).
  3. **Desempeño:** $100\%$ de los endpoints evaluados con tiempo de respuesta $< 1.000\text{ ms}$ en p95 local.
  4. **Accesibilidad y Usabilidad:** $0$ violaciones críticas WCAG 2.1 AA en `axe-core`, tema visual válido y confirmación obligatoria en operaciones destructivas.
- **Criterios de cierre de la iteración de QA:** $100\%$ de los casos diseñados ejecutados de forma automatizada, reportes JSON/JUnit/HTML generados, hallazgos clasificados por severidad, capturas de evidencia respaldadas y `git diff BACKEND FRONTEND` vacío ($0$ modificaciones al código fuente).

### 2.4 Definición y Justificación de Herramientas

| Herramienta |Versión / Ubicación | Rol en el Plan y Justificación Técnica |
|---|---|---|
| **Vitest** | `^3.2.4` (`tests/`, guiado por `.agents/skills/vitest`) | Motor unificado de ejecución multi-proyecto (`node` y `jsdom`), nativo para Vite/ESM/JSX, soporte de mocks (`vi.mock`, `vi.spyOn`) y exportación directa de reportes `json` y `junit`. |
| **Supertest** | `^7.0.0` (`tests/`) | Permite montar routers de Express en memoria para pruebas unitarias puras de Backend con `pool.query` mockeado, sin requerir red ni base de datos. |
| **React Testing Library + `@testing-library/jest-dom` + `jsdom`** | `^16.2.0` / `^26.0.0` (`tests/`) | Estándar para pruebas unitarias y de integración de componentes React 19 centradas en el comportamiento real del usuario y accesibilidad del DOM. |
| **`axe-core`** | `^4.10.2` (`tests/`) | Motor automatizado de auditoría WCAG 2.1 A/AA para evaluar accesibilidad de formularios, etiquetas y contraste enfocado en adultos mayores. |
| **ESLint 9 + `eslint-plugin-security` + `eslint-plugin-jsx-a11y`** | `^9.36.0` (`tests/`) | Análisis estático de código (SAST y accesibilidad JSX) ejecutado externamente en modo solo lectura sobre `BACKEND/src` y `FRONTEND/src`. |
| **`npm audit` (SCA)** | NPM `11.x` (`--package-lock-only`) | Auditoría estática de composición de software (CVE/CWE en `package-lock.json`) sin alterar directorios del proyecto original. |
| **Docker Compose + Navegador Integrado** | Docker Desktop (`atlas-*`) | Entorno reproducible para pruebas dinámicas de integración/seguridad y captura visual de evidencias sobre la aplicación real. |
