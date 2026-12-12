"""Informe de auditoria de seguridad con Kali Linux (EFT ISY1102) - documento aparte.
Formato del curso: titulos Arial 12, cuerpo Arial 11, interlineado 1,5, justificado."""
import os, json
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING, WD_BREAK, WD_COLOR_INDEX
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

BASE = os.path.dirname(os.path.abspath(__file__))
AUD = os.path.dirname(BASE)
CAP = os.path.join(AUD, "evidencias", "capturas")
ZAP = os.path.join(AUD, "evidencias", "04-zap")
OUT = os.path.join(BASE, "Informe_Auditoria_Seguridad_Kali_Atlas_EFT.docx")

doc = Document()
s = doc.sections[0]
s.page_height, s.page_width = Cm(27.94), Cm(21.59)
s.left_margin = s.right_margin = s.top_margin = s.bottom_margin = Cm(2.5)

def fuente(st, size, bold=False, color=None):
    st.font.name = "Arial"; st.font.size = Pt(size); st.font.bold = bold
    rpr = st.element.get_or_add_rPr(); rf = rpr.find(qn("w:rFonts"))
    if rf is None: rf = OxmlElement("w:rFonts"); rpr.append(rf)
    for a in ("w:asciiTheme", "w:hAnsiTheme", "w:eastAsiaTheme", "w:cstheme"):
        if rf.get(qn(a)) is not None: del rf.attrib[qn(a)]
    for a in ("w:ascii", "w:hAnsi", "w:eastAsia", "w:cs"): rf.set(qn(a), "Arial")
    if color is not None: st.font.color.rgb = color

n = doc.styles["Normal"]; fuente(n, 11)
n.paragraph_format.line_spacing_rule = WD_LINE_SPACING.ONE_POINT_FIVE
n.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
n.paragraph_format.space_after = Pt(6)
for lvl in (1, 2):
    st = doc.styles[f"Heading {lvl}"]; fuente(st, 12, True, RGBColor(0x1F, 0x3A, 0x5F)); st.font.italic = False
    st.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT; st.paragraph_format.keep_with_next = True
    st.paragraph_format.space_before = Pt(12 if lvl == 1 else 8); st.paragraph_format.space_after = Pt(4)

def H(t, l=1): doc.add_heading(t, level=l)
def P(t, neg=None, amarillo=False):
    p = doc.add_paragraph()
    if neg: r = p.add_run(neg); r.bold = True
    r = p.add_run(t)
    if amarillo: r.font.highlight_color = WD_COLOR_INDEX.YELLOW
    return p
def B(t, neg=None):
    p = doc.add_paragraph(style="List Bullet"); p.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    if neg: r = p.add_run(neg); r.bold = True
    p.add_run(t)
def sombra(c, hx):
    tcPr = c._tc.get_or_add_tcPr(); sh = OxmlElement("w:shd")
    sh.set(qn("w:val"), "clear"); sh.set(qn("w:color"), "auto"); sh.set(qn("w:fill"), hx); tcPr.append(sh)
SEV = {"Crítica": "F4CCCC", "Alta": "FCE5CD", "Media": "FFF2CC", "Baja": "D9EAD3"}
def T(enc, filas, anchos, tam=8, col_sev=None):
    t = doc.add_table(rows=1, cols=len(enc)); t.style = "Table Grid"; t.alignment = WD_TABLE_ALIGNMENT.CENTER
    for i, h in enumerate(enc):
        c = t.rows[0].cells[i]; c.text = ""; r = c.paragraphs[0].add_run(h)
        r.bold = True; r.font.size = Pt(tam); r.font.color.rgb = RGBColor(255, 255, 255); sombra(c, "1F3A5F")
    for f in filas:
        cs = t.add_row().cells
        for i, v in enumerate(f):
            cs[i].text = ""; r = cs[i].paragraphs[0].add_run(str(v)); r.font.size = Pt(tam)
        if col_sev is not None and f[col_sev] in SEV: sombra(cs[col_sev], SEV[f[col_sev]])
    for row in t.rows:
        for i, c in enumerate(row.cells):
            c.width = Cm(anchos[i])
            for p in c.paragraphs:
                p.paragraph_format.line_spacing_rule = WD_LINE_SPACING.SINGLE
                p.paragraph_format.space_after = Pt(0); p.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT
    doc.add_paragraph().paragraph_format.space_after = Pt(0)
FIG = [0]
def F(nombre, ley, w=15.5):
    ruta = os.path.join(CAP, nombre)
    if not os.path.exists(ruta): return
    p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER; p.paragraph_format.keep_with_next = True
    p.add_run().add_picture(ruta, width=Cm(w)); FIG[0] += 1
    c = doc.add_paragraph(); c.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = c.add_run(f"Figura {FIG[0]}. {ley}"); r.italic = True; r.font.size = Pt(9)
def salto(): doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)

# ------------------------------------------------------------------ ZAP (desde JSON)
def zap_alertas(archivo):
    ruta = os.path.join(ZAP, archivo)
    if not os.path.exists(ruta): return None
    j = json.load(open(ruta, encoding="utf-8"))
    return [(a["riskdesc"].split(" (")[0], a["alert"], a["count"], a.get("cweid", "")) for st in j.get("site", []) for a in st.get("alerts", [])]
zap_front = zap_alertas("zap-baseline-frontend.json")
zap_api = zap_alertas("zap-api-backend.json")
RIESGO_ES = {"High": "Alto", "Medium": "Medio", "Low": "Bajo", "Informational": "Informativo"}

# ================================================================== PORTADA
for _ in range(4): doc.add_paragraph()
def centro(t, tam=11, neg=False, amarillo=False):
    p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run(t); r.font.size = Pt(tam); r.bold = neg
    if amarillo: r.font.highlight_color = WD_COLOR_INDEX.YELLOW
centro("Evaluación Final Transversal", 12, True)
centro("Informe de Auditoría de Seguridad con Kali Linux", 12, True)
centro("Pentest y auditoría de código del Sistema de Gestión Atlas (Caso A)", 11)
doc.add_paragraph()
centro("ISY1102 · Seguridad y Calidad en el Desarrollo de Software", 11)
for _ in range(3): doc.add_paragraph()
centro("Integrantes", 11, True)
centro("[COMPLETAR: nombres completos del grupo]", amarillo=True)
centro("Sección: [COMPLETAR] · Grupo: [COMPLETAR]", amarillo=True)
centro("Docente: Cristian Medina")
centro("Fecha de ejecución: 12 de diciembre de 2026")
centro("Duoc UC", 11, True)
salto()

# ================================================================== 1
H("1. Resumen ejecutivo")
P("Se realizó una auditoría de seguridad del Sistema de Gestión Atlas sobre el código fuente congelado del repositorio del examen "
  "transversal, combinando pruebas de penetración desde una estación Kali Linux, análisis dinámico con OWASP ZAP y auditoría "
  "estática del código, las dependencias y el historial de versiones. El trabajo complementa las pruebas automatizadas ya "
  "documentadas por el equipo: confirma sus defectos con herramientas de pentest y agrega los que no estaban registrados.")
T(["Indicador", "Resultado"], [
    ["Hallazgos confirmados", "15 (4 críticos, 3 altos, 6 medios, 2 bajos) — 10 nuevos y 5 que confirman defectos del equipo"],
    ["Controles conformes", "4, más 2 falsos positivos descartados (nikto y la «SQL Injection» de ZAP)"],
    ["Herramientas", "nmap, whatweb, nikto, gobuster, hydra, ffuf, sqlmap, PyJWT, psql, OWASP ZAP, Semgrep, Gitleaks, npm audit"],
    ["Acceso sin credenciales de Atlas", "Sí: por forja de JWT con el secreto publicado y por PostgreSQL con credenciales por defecto"],
    ["Veredicto", "NO APTO para producción: datos personales y financieros expuestos, contrario a la Ley 21.719"],
], [5, 11], tam=9)
P("Dos rutas independientes permiten a un atacante sin cuenta en Atlas obtener todos los datos: (1) el secreto de firma de los "
  "tokens está publicado en el README y en el historial público de git, lo que permite fabricar un token de administrador; y (2) la "
  "base de datos PostgreSQL acepta las credenciales por defecto postgres/postgres con privilegios de superusuario, dejando a la "
  "vista contraseñas en texto plano, RUT y cuentas bancarias de clientes.", "Hallazgo principal. ")

# ================================================================== 2
H("2. Alcance, autorización y restricciones")
B("contenedores atlas-frontend (nginx), atlas-backend (Express) y atlas-postgres (PostgreSQL 15) del entorno local en Docker, "
  "red atlas-network.", "Objetivos: ")
B("pruebas autorizadas por el equipo sobre infraestructura propia. Ninguna herramienta se dirigió a sistemas de terceros.", "Autorización: ")
B("el AGENTS.md del repositorio prohíbe modificar BACKEND/ y FRONTEND/. La auditoría diagnostica y recomienda; no corrige.", "Restricción: ")
B("contraseñas, RUT y cuentas bancarias aparecen enmascarados. Los archivos .env no se abrieron; Gitleaks informa su presencia en el "
  "historial con los valores redactados.", "Confidencialidad: ")
B("todo el trabajo está en la carpeta auditoria/ de la rama auditoria, separado de tests/ y docs/.", "Trazabilidad: ")

# ================================================================== 3
H("3. Metodología y enfoques")
P("Se siguió la metodología de pruebas de penetración vista en la unidad 3 (reconocimiento, escaneo, enumeración, explotación, "
  "post-explotación y documentación), alineada con OWASP Web Security Testing Guide, combinando tres enfoques:")
T(["Enfoque", "Qué simula", "Aplicación en Atlas"], [
    ["Caja negra", "Atacante externo sin información", "nmap, whatweb, nikto, gobuster, hydra y ZAP baseline sin credenciales"],
    ["Caja gris", "Usuario legítimo o información pública", "Forja de JWT con el secreto del README, ffuf contra el login, sqlmap y ZAP autenticados"],
    ["Caja blanca", "Acceso al código fuente", "Semgrep, Gitleaks sobre el historial git, npm audit y revisión manual"],
], [3, 4.5, 8.5], tam=9)

# ================================================================== 4
H("4. Entorno y herramientas")
P("La estación de auditoría es un contenedor Kali Linux Rolling (kali/Dockerfile) conectado solo a la red local de Atlas. Las "
  "herramientas y su función en la detección de vulnerabilidades:")
T(["Herramienta", "Tipo", "Función", "Resultado en Atlas"], [
    ["nmap 7.99", "Escaneo de red", "Puertos, servicios y versiones", "PostgreSQL 5432 abierto; Express y nginx identificados"],
    ["whatweb / nikto", "Huella y servidor web", "Tecnologías, cabeceras, archivos conocidos", "X-Powered-By, CORS *, sin cabeceras de seguridad"],
    ["gobuster", "Enumeración", "Rutas ocultas de la API", "/docs (Swagger) y /roles sin autenticación"],
    ["hydra", "Credenciales", "Fuerza bruta de servicios", "postgres/postgres válido"],
    ["ffuf", "Fuzzing web", "Fuerza bruta del login", "Claves de admin y editor en 7 intentos"],
    ["PyJWT", "Criptografía", "Forja de tokens", "Token forjado aceptado con el secreto del README"],
    ["sqlmap", "Inyección", "SQLi automatizada", "Sin inyección (control conforme)"],
    ["psql", "Post-explotación", "Impacto del acceso a la base", "Contraseñas en texto plano, RUT y cuentas"],
    ["OWASP ZAP", "DAST", "Escaneo pasivo y activo autenticado", "Ver sección 5.4"],
    ["Semgrep / Gitleaks / npm audit", "SAST · secretos · SCA", "Código, historial git y dependencias", "Timing attack, XSS, secretos en git, CVE"],
], [3.3, 2.6, 4.2, 5.9], tam=8)
F("00-entorno-kali.png", "Estación Kali Linux en la red de Atlas: resolución de los tres objetivos.")

# ================================================================== 5
H("5. Ejecución y hallazgos por fase")
H("5.1 Reconocimiento y escaneo", 2)
P("El escaneo de todos los puertos TCP identificó tres servicios: nginx 1.31.11 (frontend), Node.js Express (API) y PostgreSQL, este "
  "último publicado además en el puerto 15432 del equipo anfitrión. La huella tecnológica y nikto confirmaron la divulgación de "
  "tecnología, la política CORS abierta y la ausencia de cabeceras de seguridad (PEN-09, PEN-10).")
F("01-nmap-servicios.png", "nmap: servicios y versiones de los tres contenedores.")
F("02-cabeceras-http-cors.png", "Cabeceras HTTP: X-Powered-By, Access-Control-Allow-Origin: * y versión de nginx.")
F("04-nikto-backend.png", "nikto sobre la API: cabeceras de seguridad ausentes.")
P("nikto reportó /.htpasswd y /.bash_history en el frontend. La verificación manual demostró que son falsos positivos: la aplicación "
  "de página única responde index.html a cualquier ruta (figura siguiente). gobuster descubrió la documentación Swagger publicada y "
  "/roles accesible sin sesión.")
F("05-nikto-falso-positivo-spa.png", "Verificación de falsos positivos de nikto: todas las rutas devuelven index.html.")
F("06-gobuster-rutas-api.png", "gobuster: /docs y /roles responden sin autenticación.")
F("07-hydra-postgres-credenciales-defecto.png", "hydra: PostgreSQL acepta postgres/postgres (PEN-03).")

H("5.2 Explotación controlada", 2)
P("Se confirmó con curl y en el navegador que /auditoria, /usuarios/:id, /empresas, /roles y /docs responden sin token (PEN-06, "
  "PEN-07). ffuf obtuvo las contraseñas de las dos cuentas en 7 intentos sin ningún bloqueo (PEN-05).")
F("08-acceso-sin-autenticacion.png", "Endpoints sensibles accesibles sin token.")
F("13-swagger-api-publica.png", "Swagger UI publicado en /docs: mapa completo de la API sin autenticación (PEN-07).")
F("14-auditoria-sin-sesion.png", "Bitácora de auditoría visible desde el navegador sin iniciar sesión (PEN-06).")
F("09-ffuf-fuerza-bruta-login.png", "ffuf: contraseña de admin encontrada sin bloqueo (enmascarada).")
P("El hallazgo más grave: un token firmado con el valor de JWT_SECRET publicado en el README fue aceptado por el servidor (HTTP 200), "
  "mientras que los secretos por defecto del código y del docker-compose, y el algoritmo none, fueron rechazados. Esto prueba que el "
  "secreto en uso es el publicado (PEN-01). sqlmap no encontró inyección SQL en el login ni en la búsqueda de clientes.")
F("10-jwt-forja-secreto-readme.png", "Forja de JWT: el token firmado con el secreto del README es aceptado (PEN-01).")
F("11-sqlmap-sin-inyeccion.png", "sqlmap: los parámetros no son inyectables (control conforme).")
P("Post-explotación: con las credenciales de PostgreSQL se accedió como superusuario a toda la base. Las dos contraseñas están en "
  "texto plano y los clientes exponen RUT y cuentas bancarias (PEN-04).")
F("12-postgres-cadena-datos-sensibles.png", "Acceso directo a la base: contraseñas, RUT y cuentas (enmascarados).")

H("5.3 Auditoría de código, secretos y dependencias", 2)
P("Gitleaks, ejecutado sobre el historial completo de git, encontró el secreto JWT y la cadena de conexión a la base versionados en "
  "el primer commit de un repositorio público (PEN-02). Semgrep detectó una comparación de contraseñas vulnerable a ataques de "
  "temporización (PEN-11) y la respuesta sin validar en la descarga de contratos (PEN-12). npm audit identificó 7 dependencias "
  "vulnerables en producción en el backend (una crítica) y 6 en el frontend (PEN-13). La revisión manual agregó la falta de cierre de "
  "sesión en el servidor y el almacenamiento del JWT en localStorage (PEN-08).")
F("18-gitleaks-historial-git.png", "Gitleaks: secretos en el historial git (valores redactados por la herramienta).")
F("17-semgrep-sast.png", "Semgrep: timing attack y XSS.")
F("19-npm-audit-dependencias.png", "npm audit: vulnerabilidades en producción y desarrollo.")

H("5.4 Análisis dinámico con OWASP ZAP", 2)
if zap_front or zap_api:
    P("ZAP se ejecutó en modo pasivo sobre el frontend y en modo activo, autenticado y guiado por el contrato OpenAPI, sobre la API.")
    filas = []
    for origen, lista in (("Frontend (baseline)", zap_front), ("API (escaneo activo)", zap_api)):
        for riesgo, alerta, cnt, cwe in sorted(lista or [], key=lambda x: ["High", "Medium", "Low", "Informational"].index(x[0]) if x[0] in ["High", "Medium", "Low", "Informational"] else 9):
            if alerta == "SQL Injection": alerta += " (falso positivo verificado, ver PEN-15)"
            filas.append([origen, RIESGO_ES.get(riesgo, riesgo), alerta, cnt, f"CWE-{cwe}" if cwe and cwe != "-1" else ""])
    T(["Objetivo", "Riesgo", "Alerta", "Instancias", "CWE"], filas, [3.2, 2, 7.3, 1.7, 1.8], tam=8)
    F("20-zap-resumen.png", "Resumen de alertas de OWASP ZAP.")
    P("ZAP confirmó la política CORS abierta («Cross-Domain Misconfiguration»), la falta de cabeceras de seguridad y la divulgación "
      "de errores internos (PEN-09, PEN-10). Su única alerta alta, «SQL Injection» en PUT /roles/10 con confianza baja, se verificó "
      "manualmente: la consulta está parametrizada, por lo que es un falso positivo. Sin embargo, al investigar el error 500 se "
      "descubrió un defecto real (PEN-15): sin token, el endpoint ejecuta el UPDATE del rol y luego falla al registrar la auditoría "
      "porque el usuario es nulo. Como no hay transacción, el cambio persiste, la API informa un error y la bitácora no lo registra.")
    F("21-roles-sin-auth-sin-auditoria.png", "PEN-15: el rol se modifica sin token, la API responde 500 y no queda registro en la auditoría.")
else:
    P("[Resultados de ZAP pendientes de incorporar]", amarillo=True)

# ================================================================== 6
H("6. Registro consolidado de hallazgos")
hall = [
    ["PEN-01", "JWT forjado con el secreto publicado en el README", "A02·A07 / CWE-321", "9.1", "Crítica", "Nuevo"],
    ["PEN-02", "Secretos (.env, BACKEND/.env, README) en el historial git público", "A05 / CWE-540", "9.1", "Crítica", "Nuevo"],
    ["PEN-03", "PostgreSQL con postgres/postgres, superusuario y puerto publicado", "A05·A07 / CWE-1392", "9.8", "Crítica", "Nuevo"],
    ["PEN-04", "Contraseñas en texto plano, RUT y cuentas legibles desde la base", "A02 / CWE-256", "9.8", "Crítica", "Confirma DEF-SEC-05"],
    ["PEN-05", "Login sin límite de intentos: claves halladas en 7 intentos", "A07 / CWE-307", "7.5", "Alta", "Nuevo"],
    ["PEN-06", "Endpoints sensibles sin autenticación", "A01 / CWE-306", "7.5", "Alta", "Confirma DEF-SEC-01/03/04"],
    ["PEN-13", "Dependencias con CVE en producción (7 backend, 6 frontend)", "A06 / CWE-1104", "≤ 9.x", "Alta", "Confirma CP-EST-03"],
    ["PEN-07", "Swagger UI publicado sin autenticación", "A05 / CWE-200", "5.3", "Media", "Nuevo"],
    ["PEN-08", "Sin logout en servidor; JWT en localStorage", "A07 / CWE-613", "5.4", "Media", "Nuevo"],
    ["PEN-09", "CORS * y cabeceras de seguridad ausentes", "A05 / CWE-693", "5.3", "Media", "Confirma DEF-SEC-07"],
    ["PEN-12", "Descarga de contrato sin validar contenido (XSS)", "A03 / CWE-79", "6.1", "Media", "Confirma DEF-SEC-06"],
    ["PEN-15", "PUT /roles sin token: el cambio persiste sin auditoría y la API responde 500", "A01·A09 / CWE-778", "5.3", "Media", "Nuevo"],
    ["PEN-14", "Despliegue no reproducible (uploads/ y CRLF en init-db.sh)", "ISO 25010", "N/A", "Media", "Nuevo"],
    ["PEN-10", "Divulgación de tecnología y versión", "A05 / CWE-497", "3.7", "Baja", "Nuevo"],
    ["PEN-11", "Comparación de contraseña vulnerable a timing attack", "A02 / CWE-208", "3.7", "Baja", "Nuevo"],
]
T(["ID", "Hallazgo", "OWASP / CWE", "CVSS", "Severidad", "Relación"], hall, [1.7, 6.2, 2.7, 1.2, 1.7, 2.5], tam=8, col_sev=4)
P("Detalle de vectores CVSS, herramientas y evidencias por hallazgo en auditoria/REGISTRO_HALLAZGOS.md.")

H("7. Controles conformes y falsos positivos")
T(["Control", "Prueba", "Resultado"], [
    ["Inyección SQL (login y búsqueda)", "sqlmap: boolean, error, union y stacked", "No inyectable: consultas parametrizadas"],
    ["JWT con secretos por defecto", "PyJWT con «inseguro» y el valor del docker-compose", "Rechazado (401)"],
    ["JWT con alg=none", "PyJWT, token sin firma", "Rechazado (401)"],
    ["Archivos sensibles en el frontend", "nikto y verificación manual", "Falsos positivos (la SPA devuelve index.html)"],
    ["«SQL Injection» en PUT /roles (ZAP, confianza baja)", "Revisión del código y repetición con curl", "Falso positivo: consulta parametrizada; el 500 proviene de PEN-15"],
], [4.5, 6, 5.5], tam=9)

H("8. Cadena de ataque")
P("README o historial git público → secreto JWT (PEN-02) → token de administrador forjado (PEN-01) → lectura y modificación de "
  "clientes, contratos y auditoría de cualquier empresa.", "Ruta 1: ")
P("nmap → PostgreSQL publicado → hydra → postgres/postgres superusuario (PEN-03) → contraseñas en texto plano, RUT y cuentas "
  "bancarias (PEN-04) → con las contraseñas, acceso a la aplicación como cualquier usuario.", "Ruta 2: ")
P("Ninguna de las dos requiere una cuenta en Atlas ni interacción de la víctima, lo que explica la severidad crítica.")

H("9. Recomendaciones priorizadas")
T(["Plazo", "Acción", "Hallazgos"], [
    ["Inmediato (24-48 h)", "Rotar JWT_SECRET y la contraseña de PostgreSQL; eliminar los secretos del historial git (git filter-repo) y del README; agregar .env a .gitignore", "PEN-01, 02, 03"],
    ["Inmediato", "No publicar el puerto de PostgreSQL fuera de la red de Docker; usar un usuario de aplicación con privilegios mínimos (no superusuario)", "PEN-03, 04"],
    ["Corto plazo (1-2 semanas)", "Hash de contraseñas con bcrypt o argon2 y migración de las existentes; comparación en tiempo constante", "PEN-04, 11"],
    ["Corto plazo", "Middleware de autenticación y autorización por empresa en todos los endpoints; limitar intentos de login (429) y bloquear cuentas temporalmente", "PEN-05, 06"],
    ["Corto plazo", "helmet (CSP, HSTS, nosniff), CORS restringido al dominio del frontend, ocultar X-Powered-By y server_tokens off en nginx", "PEN-09, 10"],
    ["Corto plazo", "Validar tipo (firma PDF) y tamaño de los archivos subidos; Content-Disposition attachment", "PEN-12"],
    ["Corto plazo", "Operaciones de escritura y su registro de auditoría dentro de una misma transacción (BEGIN/COMMIT/ROLLBACK); auditoría obligatoria", "PEN-15"],
    ["Mediano plazo", "Logout con revocación de tokens; cookies HttpOnly en lugar de localStorage; Swagger solo fuera de producción", "PEN-07, 08"],
    ["Mediano plazo", "npm audit fix y actualización de dependencias; Dependabot; integrar Gitleaks, Semgrep, ZAP y npm audit en CI/CD", "PEN-13"],
    ["Mediano plazo", "Agregar .gitattributes (*.sh eol=lf) y versionar uploads/.gitkeep para despliegues reproducibles", "PEN-14"],
], [3.2, 9.8, 3], tam=8)

H("10. Impacto normativo")
B("PEN-01 a PEN-06 permiten el acceso no autorizado a datos personales y financieros. La ley exige medidas de seguridad adecuadas y la "
  "notificación de brechas a la Agencia de Protección de Datos Personales y a los titulares.", "Ley 19.628 y Ley 21.719 (vigente desde el 01-12-2026): ")
B("exige gestionar vulnerabilidades y preservar la trazabilidad. PEN-06 permite leer y alterar la bitácora de auditoría.", "Ley 21.663, Ley Marco de Ciberseguridad: ")
B("A.5.17 información de autenticación (PEN-02, 03, 05); A.8.5 autenticación segura (PEN-01, 08); A.8.24 criptografía (PEN-04, 11); "
  "A.8.8 vulnerabilidades técnicas (PEN-13); A.8.28 codificación segura (PEN-11, 12).", "ISO/IEC 27001:2022: ")

H("11. Conclusión")
P("Atlas no está en condiciones de procesar datos reales. Las pruebas automatizadas del equipo ya mostraban defectos de control de "
  "acceso; el pentest demuestra que se pueden explotar de punta a punta sin credenciales, y suma dos causas raíz que no estaban "
  "documentadas: secretos publicados en el repositorio y una base de datos con credenciales por defecto. Ambas se corrigen en horas "
  "(rotación de secretos y configuración), por lo que deben abordarse antes que cualquier otra mejora. La aplicación sí resiste la "
  "inyección SQL gracias a sus consultas parametrizadas, lo que muestra que el problema no es la codificación de las consultas, sino "
  "la gestión de secretos, la autenticación y la configuración del despliegue.")

H("Anexo. Reproducibilidad")
P("Todo el trabajo puede repetirse con los scripts de auditoria/scripts (ver auditoria/README.md): levantar Atlas con docker compose, "
  "levantar la estación con docker-compose.kali.yml y ejecutar 01-reconocimiento.sh y 02-explotacion.sh dentro del contenedor. "
  "Las evidencias originales (XML de nmap, logs de sqlmap, JSON de ZAP, Semgrep, Gitleaks y npm audit) están en auditoria/evidencias "
  "y auditoria/codigo.")

doc.save(OUT)
print(OUT)
