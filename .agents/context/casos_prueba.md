# Casos de prueba

Este MD contiene los casos de prueba de este software que se ejecutarán en el pipeline de github actions

## Pruebas funcionales (CP-01 a CP-09)

## CP-01 · Autenticación con credenciales válidas e inválidas
- **Requerimiento:** RF-1.1; NFR-SEG-9
- **Tipo, prioridad y herramienta:** Funcional (integración API) · Alta · Vitest y Supertest
- **Precondiciones y entradas:** Precondición: usuario admin_a registrado. Entradas: (a) usuario y contraseña correctos; (b) contraseña incorrecta; (c) usuario inexistente; (d) campos vacíos.
- **Resultado esperado:** (a) Respuesta 200 con token JWT firmado y con fecha de expiración. (b) y (c) Respuesta 401 con el mismo mensaje genérico. (d) Respuesta 400 con indicación del campo faltante. No se emite token en (b), (c) ni (d).
- **Criterio de aceptación:** Token emitido solo en (a); mensajes de (b) y (c) idénticos, sin permitir enumerar usuarios; respuesta en menos de 300 ms.
- **Resultado obtenido:** Pendiente de ejecución en el pipeline.

## CP-02 · Cierre de sesión y revocación del token
- **Requerimiento:** RF-1.2; NFR-SEG-9
- **Tipo, prioridad y herramienta:** Funcional (integración API) · Alta · Vitest y Supertest
- **Precondiciones y entradas:** Sesión iniciada con admin_a. Entradas: solicitud de cierre de sesión; luego solicitud de listado de clientes con el mismo token; solicitud con un token de firma alterada; solicitud con un token expirado (generado con vencimiento pasado en el entorno de pruebas).
- **Resultado esperado:** Cierre de sesión confirmado. Las solicitudes posteriores con el token revocado, alterado o expirado responden 401 y no entregan datos.
- **Criterio de aceptación:** Cero respuestas con datos tras el cierre de sesión; las tres variantes de token son rechazadas.
- **Resultado obtenido:** Pendiente de ejecución en el pipeline.

## CP-03 · Registro de usuario, creación de empresa y rol por defecto
- **Requerimiento:** RF-2.1, RF-2.2, RF-2.3; RB-1; política de contraseñas
- **Tipo, prioridad y herramienta:** Funcional (extremo a extremo y API) · Alta · Cypress y Vitest
- **Precondiciones y entradas:** Precondición: visitante sin sesión. Entradas: (a) registro con nombre de usuario, correo y contraseña de 12 caracteres con mayúscula, minúscula, número y símbolo, y creación de empresa con nombre, dirección, teléfono y correo; (b) registro con un correo ya existente; (c) contraseña de 8 caracteres sin símbolo.
- **Resultado esperado:** (a) Usuario y empresa creados; el usuario queda con rol administrador en la relación empresa_usuarios. (b) Rechazo con mensaje de correo ya registrado, según RB-1. (c) Rechazo por incumplir la política de contraseñas.
- **Criterio de aceptación:** Un único registro por correo; rol administrador asignado al primer usuario; ninguna contraseña inválida queda almacenada.
- **Resultado obtenido:** Pendiente de ejecución en el pipeline.

## CP-04 · Permisos por rol: administrador, editor y visitante
- **Requerimiento:** RF-3.1, RF-3.2, RF-3.3; RB-4, RB-5; NFR-SEG-4
- **Tipo, prioridad y herramienta:** Funcional y seguridad (tabla de decisión) · Crítica · Vitest y Supertest
- **Precondiciones y entradas:** Perfiles: admin_a, editor_a y solicitud sin token. Entradas: crear, editar y eliminar cliente; crear, modificar y eliminar usuario de la empresa; listar clientes (6 operaciones de escritura y 1 de lectura por perfil).
- **Resultado esperado:** admin_a: operaciones permitidas (respuestas 2xx). editor_a: lectura permitida; las seis escrituras rechazadas con 403 y sin cambios en la base de datos. Sin token: respuesta 401 en todas las operaciones.
- **Criterio de aceptación:** Las 21 combinaciones coinciden al 100 % con lo esperado; ningún cambio en la base de datos originado por el editor.
- **Resultado obtenido:** Pendiente de ejecución en el pipeline.

## CP-05 · Gestión de clientes: validación, paginación y filtro
- **Requerimiento:** RF-4.1, RF-4.2, RF-4.3
- **Tipo, prioridad y herramienta:** Funcional (partición de equivalencia y valores límite) · Alta · Vitest, Supertest y Cypress
- **Precondiciones y entradas:** Cliente válido (nombre, correo, teléfono, dirección); nombre vacío; correo sin arroba; correo repetido (el correo es único en la base de datos); RUT con formato inválido; nombre de 255 y de 256 caracteres (límite operativo propuesto); caracteres alfanuméricos con tildes y ñ. Con 25 clientes cargados: páginas 1 y 2, y filtro por nombre «Alfa».
- **Resultado esperado:** Cliente válido creado (201). Entradas inválidas rechazadas (400) con mensaje por campo. Correo repetido rechazado. La paginación entrega subconjuntos sin repeticiones y el filtro devuelve solo coincidencias.
- **Criterio de aceptación:** Ningún registro inválido persistido; paginación sin duplicados ni omisiones; filtro sin falsos positivos.
- **Resultado obtenido:** Pendiente de ejecución en el pipeline.

## CP-06 · Contratos: creación, asociación a un cliente y estado según fechas
- **Requerimiento:** RF-5.1, RF-5.4; RB-3
- **Tipo, prioridad y herramienta:** Funcional (transición de estados) · Alta · Vitest y Supertest
- **Precondiciones y entradas:** Con fecha de inicio = hoy − 30 días: (a) fecha de término = hoy + 180 días; (b) fecha de término = hoy + 7 días; (c) fecha de término = hoy − 1 día; (d) fecha de término anterior a la de inicio; (e) intento de asociar el mismo contrato a un segundo cliente.
- **Resultado esperado:** (a) Estado activo. (b) Estado vence. (c) Estado expirado. (d) Contrato rechazado. (e) Rechazo o ausencia de la segunda asociación. El umbral que define «vence» se registra al ejecutar y se contrasta con la ERS.
- **Criterio de aceptación:** Estado calculado coincide con las fechas en el 100 % de los casos; ningún contrato con término anterior al inicio; cada contrato con un solo cliente.
- **Resultado obtenido:** Pendiente de ejecución en el pipeline.

## CP-07 · Adjuntar y almacenar documentos del contrato
- **Requerimiento:** RF-5.2, RF-5.3; NFR-SEG-5
- **Tipo, prioridad y herramienta:** Funcional y seguridad · Alta · Vitest, Supertest y OWASP ZAP
- **Precondiciones y entradas:** Archivos PDF, DOC, PPT, JPG y PNG de 1 MB; un ejecutable (.exe) renombrado como .pdf; un archivo de 25 MB (supera el máximo operativo propuesto de 10 MB); un archivo con nombre que contiene secuencias de ruta (`../`); un segundo documento sobre el mismo contrato.
- **Resultado esperado:** Formatos permitidos aceptados y guardados en el almacenamiento interno, con su referencia en la tabla documentos_contrato. El ejecutable, el archivo sobredimensionado y el nombre con secuencias de ruta se rechazan con mensaje claro. Para el segundo documento se registra el comportamiento (reemplazo o rechazo), pues la ERS indica un documento por contrato.
- **Criterio de aceptación:** Solo tipos permitidos persistidos; archivo físico y referencia en la base de datos coinciden; ningún archivo escrito fuera de la carpeta de documentos.
- **Resultado obtenido:** Pendiente de ejecución en el pipeline.

## CP-08 · Enlace para compartir el documento y control de acceso
- **Requerimiento:** RF-5.5; NFR-SEG-4
- **Tipo, prioridad y herramienta:** Funcional y seguridad · Alta · Vitest y Supertest
- **Precondiciones y entradas:** admin_a genera el enlace del documento de un contrato; acceso con el enlace válido; acceso con un identificador alterado; acceso al documento de la empresa B con un enlace de la empresa A; editor_a intenta generar un enlace.
- **Resultado esperado:** El enlace válido permite acceder solo al documento indicado. El enlace alterado o inexistente responde 403 o 404 sin revelar información. El editor no puede generar enlaces (403).
- **Criterio de aceptación:** Ningún documento accesible fuera del alcance del enlace; los identificadores del enlace no son secuenciales ni adivinables.
- **Resultado obtenido:** Pendiente de ejecución en el pipeline.

## CP-09 · Registro de auditoría de acciones críticas
- **Requerimiento:** RF-6.1; NFR-SEG-6
- **Tipo, prioridad y herramienta:** Funcional (integración con base de datos) · Alta · Vitest y Supertest
- **Precondiciones y entradas:** Con admin_a: crear, editar y eliminar un cliente; crear un contrato; subir y descargar un documento; crear un usuario. Con editor_a: intento rechazado de eliminar un cliente.
- **Resultado esperado:** Un registro en la tabla auditoria por cada acción exitosa, con usuario, acción, entidad afectada y fecha y hora. El intento rechazado no modifica datos. Los registros no contienen contraseñas, tokens ni contenido de documentos.
- **Criterio de aceptación:** Cantidad de registros igual a la de acciones ejecutadas; campos completos; ningún dato sensible en los registros.
- **Resultado obtenido:** Pendiente de ejecución en el pipeline.

## Casos de prueba no funcionales (CP-14 a CP-18)

## CP-14 · Rendimiento y carga
- **Requerimiento:** NFR-PERF-1, NFR-PERF-2, NFR-PERF-3
- **Tipo, prioridad y herramienta:** No funcional (rendimiento) · Alta · JMeter y Lighthouse CI
- **Precondiciones y entradas:** (a) carga normal de 50 usuarios virtuales durante 10 minutos, con 70 % de lecturas (listar clientes y contratos) y 30 % de escrituras; (b) 200 usuarios concurrentes durante 10 minutos; (c) carga de la página principal con perfil móvil de red 4G simulada.
- **Resultado esperado:** (a) Percentil 95 de las operaciones CRUD simples inferior a 300 ms. (b) Tasa de error inferior al 1 % y servicios disponibles. (c) Página principal cargada en menos de 2 s.
- **Criterio de aceptación:** Se cumplen los tres umbrales; resultados registrados con percentiles p50, p95 y p99 y gráficos.
- **Resultado obtenido:** Pendiente de ejecución en el pipeline (secciones 5 y 6).

## CP-15 · Usabilidad y accesibilidad
- **Requerimiento:** NFR-USAB-1, NFR-USAB-2, NFR-USAB-3, NFR-USAB-4; criterios WCAG
- **Tipo, prioridad y herramienta:** No funcional (usabilidad) · Media · cuestionario SUS y axe-core
- **Precondiciones y entradas:** 5 usuarios, al menos 2 de ellos adultos mayores, realizan 3 tareas: registrarse y crear una empresa; encontrar un cliente y ver sus contratos; provocar un error de formulario. Análisis automático de contraste y etiquetas con axe-core.
- **Resultado esperado:** Tareas completadas sin asistencia. Mensajes de error comprensibles con ayuda contextual. Contraste y tamaño de controles adecuados. Acceso a los contratos en dos pasos.
- **Criterio de aceptación:** Puntaje SUS igual o superior a 68; cero violaciones críticas de axe-core en contraste y etiquetas.
- **Resultado obtenido:** Pendiente de ejecución en el pipeline (secciones 5 y 6).

## CP-16 · Compatibilidad y diseño responsivo
- **Requerimiento:** NFR-COMPAT-1, NFR-COMPAT-2
- **Tipo, prioridad y herramienta:** No funcional (compatibilidad) · Media · Cypress
- **Precondiciones y entradas:** Flujos de inicio de sesión, listado de clientes y carga de documento en un navegador moderno (Chrome), con resoluciones de 375 × 667 (móvil), 768 × 1024 (tablet) y 1366 × 768 (escritorio).
- **Resultado esperado:** Las mismas funcionalidades en todas las resoluciones, sin elementos cortados ni superpuestos.
- **Criterio de aceptación:** El 100 % de las resoluciones ejecutadas aprobadas, con capturas de pantalla como evidencia.
- **Resultado obtenido:** Pendiente de ejecución en el pipeline (secciones 5 y 6).

## CP-17 · Respaldo, restauración y migración de datos
- **Requerimiento:** NFR-SEG-7, NFR-DIS-1, NFR-DIS-2
- **Tipo, prioridad y herramienta:** No funcional (disponibilidad y recuperación) · Alta · pg_dump, pg_restore y scripts del pipeline
- **Precondiciones y entradas:** Respaldo completo de la base de datos y del volumen de documentos; destrucción del entorno; restauración en un entorno limpio; comparación de conteos y sumas de verificación; actualización de la imagen con datos existentes. Para NFR-DIS-1 se verifica el mecanismo de monitoreo del servicio.
- **Resultado esperado:** Restauración completa sin pérdida de registros ni de documentos. Tiempos medidos y comparados con RPO ≤ 24 h y RTO ≤ 4 h. La actualización conserva los datos.
- **Criterio de aceptación:** Conteos e integridad idénticos; RPO y RTO cumplidos; política de respaldo documentada. La medición mensual del 99,5 % requiere operación en producción.
- **Resultado obtenido:** Pendiente de ejecución en el pipeline (secciones 5 y 6).

## CP-18 · Protección de datos personales y derechos del titular
- **Requerimiento:** NFR-SEG-8; Leyes 19.628 y 21.719 (principios y derechos)
- **Tipo, prioridad y herramienta:** No funcional (cumplimiento normativo) · Alta · revisión guiada, Vitest y Supertest
- **Precondiciones y entradas:** Revisión de los datos que solicitan los formularios de registro y de clientes (minimización y finalidad); modificación de los datos de un cliente (rectificación); eliminación de un cliente y de sus contratos (supresión); consulta de los registros de auditoría y de los respaldos tras la eliminación.
- **Resultado esperado:** Solo se solicitan datos necesarios para la finalidad. Los datos modificados se actualizan en todas las vistas. Los datos eliminados no son accesibles desde la aplicación. Los registros no contienen datos personales innecesarios. Existe un plazo de conservación definido.
- **Criterio de aceptación:** Cada principio evaluado queda con evidencia de cumplimiento o con observación documentada. Es una verificación técnica y no una certificación de cumplimiento legal.
- **Resultado obtenido:** Pendiente de ejecución en el pipeline (secciones 5 y 6).

## Casos de prueba de seguridad (CP-10 a CP-13)

## CP-10 · Aislamiento de datos entre empresas
- **Requerimiento:** NFR-SEG-4; RB-2; OWASP A01 (control de acceso)
- **Tipo, prioridad y herramienta:** Seguridad (autorización) · Crítica · Vitest, Supertest y OWASP ZAP
- **Precondiciones y entradas:** Con admin_a (empresa A): solicitar, modificar y eliminar por identificador clientes, contratos, documentos y usuarios de la empresa B; recorrer identificadores consecutivos; omitir el parámetro de empresa en las consultas.
- **Resultado esperado:** Todas las solicitudes responden 403 o 404 sin datos de la empresa B. Los listados de la empresa A contienen solo datos de A. Sin cambios en los datos de B.
- **Criterio de aceptación:** Cero registros de otra empresa en cualquier respuesta; cero modificaciones cruzadas.
- **Resultado obtenido:** Pendiente de ejecución en el pipeline (secciones 5 y 6).

## CP-11 · Inyección SQL y XSS en los campos de entrada
- **Requerimiento:** NFR-SEG-5; RF-4.3; OWASP A03 (inyección)
- **Tipo, prioridad y herramienta:** Seguridad (entradas maliciosas) · Alta · OWASP ZAP, Vitest y Supertest
- **Precondiciones y entradas:** Entradas en los formularios de inicio de sesión, clientes y contratos: `' OR '1'='1' --`; `'; DROP TABLE clientes; --`; `<script>alert(1)</script>`; `<img src=x onerror=alert(1)>`. Solicitud de escritura desde un origen no autorizado y verificación de que el token no se acepte por cookie.
- **Resultado esperado:** Entradas rechazadas o tratadas como texto literal. Sin mensajes de error de PostgreSQL. Ningún script se ejecuta al mostrar los datos. Tablas intactas. Solicitudes desde orígenes no autorizados rechazadas.
- **Criterio de aceptación:** Cero hallazgos de inyección o XSS de severidad alta o crítica en el reporte de ZAP; mensajes de error genéricos, sin detalles internos.
- **Resultado obtenido:** Pendiente de ejecución en el pipeline (secciones 5 y 6).

## CP-12 · Protección de credenciales y de datos en reposo
- **Requerimiento:** NFR-SEG-2, NFR-SEG-3; Ley 21.719 (principio de seguridad)
- **Tipo, prioridad y herramienta:** Seguridad (configuración y datos) · Crítica · consulta SQL en el entorno de pruebas y Gitleaks
- **Precondiciones y entradas:** Registro de un usuario con contraseña de prueba y consulta de la columna contrasena_hash; revisión de los datos de clientes y de los documentos almacenados en el volumen de documentos; búsqueda de secretos en el repositorio y en la configuración.
- **Resultado esperado:** La contraseña se almacena como hash bcrypt (prefijo `$2a$`, `$2b$` o `$2y$`) y no en texto plano. Los datos personales y los documentos están cifrados en reposo según NFR-SEG-3. No hay secretos en el repositorio.
- **Criterio de aceptación:** Cero contraseñas en texto plano; cifrado en reposo evidenciado o brecha documentada como hallazgo; cero secretos detectados.
- **Resultado obtenido:** Pendiente de ejecución en el pipeline (secciones 5 y 6).

## CP-13 · Cifrado en tránsito (TLS)
- **Requerimiento:** NFR-SEG-1
- **Tipo, prioridad y herramienta:** Seguridad (transporte) · Crítica · testssl.sh y OWASP ZAP
- **Precondiciones y entradas:** Conexión al frontend y a la API por HTTP y por HTTPS; análisis de versiones y suites TLS; revisión de la conexión del backend con PostgreSQL y de los puertos publicados.
- **Resultado esperado:** HTTP se redirige a HTTPS o se rechaza. Solo TLS 1.2 o superior con suites vigentes. La base de datos no es accesible sin cifrado desde fuera de la red interna.
- **Criterio de aceptación:** Ningún servicio accesible sin cifrado desde fuera del entorno. La configuración entregada publica los puertos 3350, 4450 y 15432 por HTTP o sin TLS, por lo que se prevé un hallazgo que se documentará con su mitigación (terminación TLS en un proxy inverso y puerto de base de datos no expuesto).
- **Resultado obtenido:** Pendiente de ejecución en el pipeline (secciones 5 y 6).