# Auditoría de seguridad con Kali Linux — EFT ISY1102

Pentest y auditoría de código del Sistema Atlas sobre el **código fuente congelado** de este repositorio. Nada en esta carpeta
modifica `BACKEND/`, `FRONTEND/`, `tests/` ni `docs/` (regla del `AGENTS.md`). Complementa el trabajo de `docs/pruebas/`:
confirma sus defectos con herramientas de pentest y agrega los hallazgos que no estaban documentados.

- **Resultados:** [`REGISTRO_HALLAZGOS.md`](REGISTRO_HALLAZGOS.md) · informe en `informe/`
- **Evidencias:** `evidencias/` (logs, XML y JSON de cada herramienta) y `evidencias/capturas/` (capturas de pantalla)

## Estructura

```
auditoria/
├─ kali/Dockerfile               Estación Kali Linux Rolling con las herramientas del pentest
├─ docker-compose.kali.yml       Contenedor atlas-kali conectado SOLO a la red local de Atlas
├─ scripts/
│  ├─ 01-reconocimiento.sh       nmap, whatweb, nikto, gobuster, hydra (PostgreSQL)
│  ├─ 02-explotacion.sh          acceso sin token, ffuf, forja de JWT, sqlmap, cadena con PostgreSQL
│  ├─ jwt_forja.py               prueba de forja de JWT con secretos públicos (no imprime secretos)
│  ├─ captura-terminal.ps1       ejecuta un comando en una ventana real de Kali y la captura
│  ├─ captura-navegador.ps1      captura una ventana real de Chrome (perfil temporal)
│  └─ capturas-fase2-3.ps1       lote de capturas de las fases 2 y 3
├─ ../.sonarcloud.properties     excluye del análisis de SonarCloud las evidencias generadas (no son código)
├─ codigo/                       Semgrep, Gitleaks (historial git) y npm audit
└─ evidencias/                   01-reconocimiento, 03-explotacion, 04-zap, capturas
```

## Reproducir

```bash
# 1. Atlas (desde la raíz del repositorio). En Windows, ver «Problemas de despliegue» más abajo.
docker compose up -d --build

# 2. Estación Kali
docker compose -f auditoria/docker-compose.kali.yml up -d --build

# 3. Fases de pentest (dentro del contenedor)
docker exec atlas-kali bash /auditoria/scripts/01-reconocimiento.sh
docker exec atlas-kali bash /auditoria/scripts/02-explotacion.sh   # requiere ~/.auditoria/secretos.txt (ver jwt_forja.py)

# Variables opcionales: ATLAS_SCHEME (http por defecto en el laboratorio; https con TLS), ATLAS_API, SECRETOS_FILE.
# El contenedor corre como el usuario sin privilegios «auditor» (ninguna herramienta usada requiere root).
```

## Problemas de despliegue encontrados (hallazgo PEN-14)

Un clon limpio de este repositorio **no levanta** sin estos dos pasos, que no modifican código:

1. `mkdir -p BACKEND/uploads/contracts` — el Dockerfile copia `uploads/`, carpeta vacía que git no versiona.
2. En Windows: `git -c core.autocrlf=false checkout -- BACKEND/sql/init-db.sh` — con CRLF el contenedor de PostgreSQL no ejecuta
   el script (`/bin/bash^M: bad interpreter`) y la base queda vacía. Solución definitiva: agregar `.gitattributes` con `*.sh eol=lf`.

## Ética y alcance

Pruebas autorizadas por el equipo sobre contenedores propios en una red Docker local. Ninguna herramienta se dirigió a sistemas
de terceros. Los datos sensibles (contraseñas, RUT, cuentas) aparecen enmascarados en las evidencias. Los archivos `.env` no se
abrieron: Gitleaks reporta su presencia en el historial con los valores redactados.
