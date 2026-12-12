# Registro de hallazgos — Auditoría de seguridad con Kali Linux (EFT ISY1102)

**Sistema:** Atlas (código fuente limpio, rama `main` del repositorio del ET) · **Rama de trabajo:** `auditoria`
**Fecha de ejecución:** 12-12-2026 · **Entorno:** Docker local (red `atlas-network`), estación Kali Linux Rolling en contenedor `atlas-kali`
**Restricción:** auditoría sin modificar `BACKEND/` ni `FRONTEND/` (AGENTS.md). Los hallazgos se diagnostican y se recomiendan mitigaciones; no se corrigen.
**Alcance y ética:** pruebas autorizadas sobre contenedores propios; ningún sistema de terceros. Datos sensibles enmascarados en las evidencias.

Severidad según CVSS v3.1 (base). Las capturas están en `evidencias/capturas/`. La columna «Equipo» relaciona cada hallazgo con
los defectos ya documentados en `docs/pruebas/03-ejecucion-y-resultados.md` (DEF-SEC-xx) para no duplicar trabajo: **Nuevo** = no
estaba documentado; **Confirma** = se reprodujo con herramientas de pentest.

## Hallazgos

| ID | Hallazgo | Herramienta | OWASP / CWE | CVSS 3.1 | Severidad | Equipo | Evidencia |
|---|---|---|---|---|---|---|---|
| PEN-01 | El backend acepta JWT forjados con el secreto publicado en el README del repositorio: suplantación de cualquier usuario y empresa | Python (PyJWT) desde Kali | A02 · A07 / CWE-321, CWE-798 | 9.1 `AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:N` | Crítica | Nuevo | 10 |
| PEN-02 | Secretos versionados en el historial git (`.env`, `BACKEND/.env`, `README.md`, commit 24e8d4d) en un repositorio público | Gitleaks (modo git) | A05 / CWE-540, CWE-798 | 9.1 `AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:N` | Crítica | Nuevo (el equipo vio el secreto en código, no en el historial) | 18 |
| PEN-03 | PostgreSQL con credenciales por defecto `postgres/postgres`, rol superusuario y puerto publicado en el anfitrión (15432) | nmap, hydra, psql | A05 · A07 / CWE-1392, CWE-521 | 9.8 `AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H` | Crítica | Nuevo | 01, 07 |
| PEN-04 | Encadenamiento de PEN-03: lectura directa de contraseñas en texto plano y de RUT y cuentas bancarias de clientes | psql | A02 / CWE-256, CWE-312 | 9.8 (heredado de PEN-03) | Crítica | Confirma DEF-SEC-05 | 12 |
| PEN-05 | Login sin límite de intentos ni bloqueo: ffuf obtuvo las claves de `admin` y `editor` en 7 intentos | ffuf | A07 / CWE-307, CWE-521 | 7.5 `AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N` | Alta | Nuevo (el equipo documentó las credenciales visibles, no la fuerza bruta) | 09 |
| PEN-06 | Endpoints sensibles responden sin autenticación: `/auditoria`, `/usuarios/:id`, `/empresas`, `/roles` | curl, gobuster, Chrome | A01 / CWE-306 | 7.5 `AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N` | Alta | Confirma DEF-SEC-01, 03, 04 | 06, 08, 14, 15, 16 |
| PEN-07 | Documentación interactiva de la API (Swagger UI) publicada en `/docs` sin autenticación: mapa completo de 38 operaciones | gobuster, Chrome | A05 / CWE-200 | 5.3 `AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N` | Media | Nuevo | 06, 13 |
| PEN-08 | Sin cierre de sesión en el servidor ni revocación de tokens; el JWT se guarda en `localStorage` (robo vía XSS, válido 2 h) | Revisión de código | A07 / CWE-613, CWE-922 | 5.4 `AV:N/AC:L/PR:L/UI:R/S:U/C:H/I:N/A:N` | Media | Nuevo (el equipo documentó el rol en localStorage) | `auth.js`, `AuthContext.jsx:8,32` |
| PEN-09 | CORS `*`, ausencia de cabeceras de seguridad (CSP, nosniff, HSTS, Referrer/Permissions-Policy) en API y frontend | nikto, nmap, curl | A05 / CWE-693, CWE-942 | 5.3 | Media | Confirma DEF-SEC-07 | 02, 04 |
| PEN-10 | Divulgación de tecnología y versión (`X-Powered-By: Express`, `nginx/1.31.11`) | whatweb, nikto | A05 / CWE-497 | 3.7 `AV:N/AC:H/PR:N/UI:N/S:U/C:L/I:N/A:N` | Baja | Nuevo | 02, 03 |
| PEN-11 | Comparación de contraseña vulnerable a ataque de temporización (`!==` sobre texto plano, `auth.js:26`) | Semgrep | A02 / CWE-208 | 3.7 `AV:N/AC:H/PR:N/UI:N/S:U/C:L/I:N/A:N` | Baja | Nuevo | 17 |
| PEN-12 | Descarga de contrato devuelve contenido subido sin validar (XSS reflejado/almacenado) | Semgrep | A03 / CWE-79, CWE-434 | 6.1 | Media | Confirma DEF-SEC-06 | 17 |
| PEN-13 | Dependencias con CVE conocidas en producción: backend 7 (1 crítica: proxy-addr), frontend 6 | npm audit | A06 / CWE-1104 | hasta 9.x según CVE | Alta | Confirma CP-EST-03 (aporta la separación producción/desarrollo) | 19 |
| PEN-15 | `PUT /roles/:id` sin token modifica el rol, responde 500 y el cambio persiste sin registro de auditoría (sin transacción ni no repudio) | ZAP + curl + psql | A01 · A09 / CWE-306, CWE-778 | 5.3 `AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:L/A:N` | Media | Nuevo (amplía DEF-SEC-04: el cambio no queda auditado) | 21 |
| PEN-14 | Despliegue no reproducible desde un clon limpio: falta `BACKEND/uploads/` (la build falla) y, sin `.gitattributes`, `init-db.sh` queda con CRLF en Windows y la base no se inicializa | Docker Compose | ISO/IEC 25010 portabilidad · disponibilidad | N/A (calidad) | Media | Nuevo | `build.log`, logs de atlas-postgres |

## Controles verificados como conformes (resultados negativos)

| Control | Prueba | Resultado | Evidencia |
|---|---|---|---|
| Inyección SQL en login y búsqueda de clientes | sqlmap (boolean, error, union, stacked) | No inyectable: las consultas usan parámetros (`$1`) | 11 |
| JWT firmado con secretos por defecto (`inseguro`, valor del docker-compose) | PyJWT | Rechazados (401): el servidor usa el secreto del entorno | 10 |
| JWT con algoritmo `none` | PyJWT | Rechazado (401) | 10 |
| Archivos sensibles en el frontend (`/.htpasswd`, `/.bash_history`) | nikto + verificación manual | Falsos positivos: la SPA devuelve `index.html` | 05 |
| «SQL Injection» (alto, confianza baja) en `PUT /roles/10` | OWASP ZAP + verificación manual | Falso positivo: consulta parametrizada; el 500 lo causa la auditoría con `usuario_id` nulo (origen de PEN-15) | 20, 21 |

## Cadena de ataque más grave (para la presentación)

`README / historial git público` → **secreto JWT** (PEN-02) → **token forjado de admin** (PEN-01) → acceso a clientes, contratos y
auditoría de cualquier empresa. En paralelo: `nmap` → puerto 5432 publicado → `hydra` → **postgres/postgres superusuario** (PEN-03)
→ **dump de contraseñas en texto plano, RUT y cuentas bancarias** (PEN-04). Ambas rutas no requieren credenciales de Atlas.

## Marco normativo afectado

- **Ley 19.628 y Ley 21.719** (protección de datos personales, vigente desde el 01-12-2026): PEN-01 a PEN-06 permiten acceso no
  autorizado a datos personales y financieros; obligación de medidas de seguridad y de notificar brechas a la Agencia.
- **Ley 21.663** (Ley Marco de Ciberseguridad): gestión de vulnerabilidades y trazabilidad (PEN-06 expone y permite alterar la bitácora).
- **ISO/IEC 27001:2022:** A.5.17 información de autenticación (PEN-02, 03, 05), A.8.5 autenticación segura (PEN-01, 08),
  A.8.24 uso de criptografía (PEN-04, 11), A.8.8 vulnerabilidades técnicas (PEN-13), A.8.28 codificación segura (PEN-11, 12).
