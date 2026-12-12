# Contexto

En este proyecto se esta realizando un control de calidad y seguridad en el software. Para cubrir bien esto se cuenta con algunas especificaciónes del software

## Contexto de software

### Proposito

Este SRS describe los requerimientos funcionales y no funcionales para el desarrollo de
Atlas, una plataforma web para gestión de clientes y contratos orientada a pymes en
Chile. El documento está pensado para desarrolladores, testers, analistas de seguridad,
y stakeholders del proyecto. Define qué debe hacer el sistema, restricciones, criterios de
aceptación y trazabilidad con el esquema de base de datos provisto.

### Alcance

Atlas permitirá a usuarios registrados (por empresas) gestionar clientes, contratos y
documentos asociados, administrar usuarios y roles internos de la empresa, auditar
acciones, y garantizar cumplimiento de normativa de protección de datos y estándares de
seguridad. Debe ser accesible desde desktop, tablets y móviles, con especial atención a
la usabilidad para adultos mayores.

### Perspectiva

Atlas es una aplicación web multicapa: Frontend (React) consume API RESTful (Express)
que opera sobre PostgreSQL. El sistema centraliza datos de empresas, usuarios, clientes,
contratos y documentos.

### Funcionalidades

- Autenticación y gestión de sesión
- Registro de nuevos usuarios y creación de empresas
- Gestión de clientes (datos personales y bancarios)
- Gestión de contratos asociados a clientes; carga de documentos por contrato
- Gestión de usuarios por empresa y asignación de roles (administrador / editor)
- Registro de auditoría de acciones de usuarios
- Interfaz responsiva y accesible

### Usuarios

Cada usuario debe pertenecer a una o más empresas
- Administrador de empresa: Crea, edita, elimina clientes, contratos y usuarios
- Editor (visualizador) Sólo puede ver datos; no puede crear, editar o eliminar
- Usuario anónimo / visitante: Sólo accede al flujo de registro, sin acceso a datos.

### Restricciones

- El stack tecnológico debe ser una capa de cliente con React, capa de servidor con Express y base de datos PostgreSQL.
- Almacenamiento de documentos (PDF u otros) en storage interno con referencia en BD.
- Soporte para múltiples tamaños de pantalla y dispositivos
- Política de contraseñas, mínimo configurable (por defecto: 12 caracteres, incluir mayúsculas, minúsculas, número y símbolo).
- Hashing de contraseñas en backend (bcrypt)
- Todas las comunicaciones deben usar TLS

### Suposiciones y dependencias

- Los usuarios finales disponen de navegador moderno (Chrome, Firefox, Safari, Edge).
- Integración de correo electrónico para verificación y notificaciones
- Disponibilidad de almacenamiento suficiente para documentos.

### Requerimientos que se deben cumplir

#### RF-1 Autenticación y sesión
 
| Número de requisito | Nombre de requisito | Tipo | Prioridad |
|---|---|---|---|
| RF-1.1 | El sistema debe permitir a un usuario autenticarse con nombre_usuario y contraseña | Requisito | Alta/Esencial |
| RF-1.2 | El sistema debe soportar cierre de sesión y revocación de tokens | Requisito | Alta/Esencial |
 
**Criterio de aceptación:** Login exitoso genera un token de sesión (JWT); Logout invalida sesión.
 
#### RF-2 Registro de usuarios y creación de empresa
 
| Número de requisito | Nombre de requisito | Tipo | Prioridad |
|---|---|---|---|
| RF-2.1 | Los usuarios deben poder registrarse rápidamente ingresando usuario, contraseña y correo. Al confirmar su registro pueden crear una empresa. | Requisito | Alta/Esencial |
| RF-2.2 | Un usuario registrado puede crear una empresa con nombre, dirección, teléfono y correo. | Requisito | Alta/Esencial |
| RF-2.3 | El primer usuario creado para una empresa obtiene el rol de administrador por defecto. | Requisito | Alta/Esencial |
 
**Criterio de aceptación:** tras el registro y creación de empresa el usuario ve un Dashboard y puede administrar sus datos.
 
#### RF-3 Gestión de usuarios de empresa y roles
 
| Número de requisito | Nombre de requisito | Tipo | Prioridad |
|---|---|---|---|
| RF-3.1 | Administrador puede invitar o crear usuarios a su empresa y asignar un rol (administrador o editor). | Requisito | Alta/Esencial |
| RF-3.2 | Rol editor sólo permite visualización de datos | Requisito | Alta/Esencial |
| RF-3.3 | Administrador puede modificar o eliminar usuarios de la empresa | Requisito | Alta/Esencial |
 
**Criterio de aceptación:** Los usuarios con el rol determinado no pueden acceder a los recursos de otros roles. (Creación, edición o eliminación).
 
#### RF-4 Gestión de clientes
 
| Número de requisito | Nombre de requisito | Tipo | Prioridad |
|---|---|---|---|
| RF-4.1 | Los usuarios pueden crear clientes especificando nombre, descripción, dirección, información de contacto | Requisito | Alta/Esencial |
| RF-4.2 | Los usuarios pueden editar, eliminar y listar clientes (con paginación y filtros por nombre de empresa) | Requisito | Alta/Esencial |
| RF-4.3 | Validaciones en campos, formato aplicado, números alfanuméricos. | Requisito | Alta/Esencial |
 
**Criterios de aceptación:** Operaciones CRUD funcionan y validan correctamente el ingreso u edición. Se debe realizar una eliminación lógica solicitando al usuario confirmación antes de proceder en la operación.
 
#### RF-5 Gestión de contratos y documentos
 
| Número de requisito | Nombre de requisito | Tipo | Prioridad |
|---|---|---|---|
| RF-5.1 | Un usuario puede crear uno o múltiples contratos asociando al cliente con título, descripción, fecha de inicio y fecha de término | Requisito | Alta/Esencial |
| RF-5.2 | Los usuarios pueden adjuntar un documento por contrato en formato PDF, DOC, PPT, JPG, PNG. | Requisito | Alta/Esencial |
| RF-5.3 | Los documentos deben almacenarse en storage interno y ser referenciados en la base de datos | Requisito | Alta/Esencial |
| RF-5.4 | Para cada contrato se debe mostrar el estado (activo, vence o expirado) calculado según fecha inicio y fecha de término. | Requisito | Alta/Esencial |
| RF-5.5 | Para cada contrato se debe poder gestionar el acceso permitiendo generar un enlace para compartir el documento y su acceso. | Requisito | Alta/Esencial |
 
**Criterios de aceptación:** La subida y descarga debe considerar un tiempo no mayor a 10 segundos. El estado del contrato debe ser calculado acorde a la fecha de inicio y fecha de término.
 
#### RF-6 Auditoría
 
| Número de requisito | Nombre de requisito | Tipo | Prioridad |
|---|---|---|---|
| RF-6.1 | Registrar en auditoria las acciones críticas: creación, edición, eliminación de clientes, contratos, usuarios, subida o descarga de documentos. | Requisito | Alta/Esencial |
 
**Criterios de aceptación:** registros de auditoría generados en cada acción crítica.

### 3.3 Requisitos no funcionales
 
#### 3.3.1 Seguridad (NFR-SEG)
 
- **NFR-SEG-1:** TSL obligatorio en todas las comunicaciones
- **NFR-SEG-2:** Contraseñas con Hashing seguro (bcrypt)
- **NFR-SEG-3:** Encriptación de datos sensibles en reposo
- **NFR-SEG-4:** Control de acceso por rol en backend
- **NFR-SEG-5:** Protección contra CSRF, XSS, SQL Injection, validación y saneamiento de entrada.
- **NFR-SEG-6:** Gestión de log segura
- **NFR-SEG-7:** Políticas de respaldo y recuperación definidos
- **NFR-SEG-8:** Cumplimiento de normativas de protección de datos personales;
- **NFR-SEG-9:** Manejo de sesión mediante token de acceso (JWT).
 
**Criterio de aceptación:** auditoría de seguridad con checklist y pruebas de penetración sin hallazgos críticos.
 
#### 3.3.2 Rendimiento (NFR-PERF)
 
- **NFR-PERF-1:** Tiempo de respuesta para operaciones CRUD simples < 300 ms bajo carga normal.
- **NFR-PERF-2:** Página principal cargue en < 2s en conexión promedio móvil.
- **NFR-PERF-3:** Soporta concurrentes estimados (configurable); por defecto 200 usuarios concurrentes.
 
**Criterios de aceptación:** prueba de carga que cumplan los umbrales.
 
#### 3.3.3 Usabilidad y accesibilidad (NFR-USAB)
 
- **NFR-USAB-1:** Interfaces con tipografía legible, contraste adecuado y controles grandes para usuarios mayores.
- **NFR-USAB-2:** Flujos claros para registro y creación de empresas.
- **NFR-USAB-3:** Documentación de ayuda contextual y mensajes de errores amigables.
- **NFR-USAB-4:** Se debe escalar el flujo de acceso a la información en donde primero se accede a clientes y luego visualizar los contratos de dichos clientes.
 
**Criterios de aceptación:** pruebas con usuarios (incluyendo adultos mayores) y score de usabilidad mínimo aceptable.
 
#### 3.3.4 Disponibilidad y mantenimiento (NFR-DIS)
 
- **NFR-DIS-1:** Disponibilidad objetivo 99.5% por mes
- **NFR-DIS-2:** Actualizaciones con ventana de mantenimiento y migración de datos segura.
 
#### 3.3.5 Compatibilidad (NFR-COMPAT)
 
- **NFR-COMPAT-1:** Navegadores modernos (últimas 2 versiones de Chrome, Firefox, Safari y Edge).
- **NFR-COMPAT-2:** Responsivo para móviles y tablets
 
### 3.4 Reglas de negocio (RB)
 
- **RB-1:** Un mismo correo no puede existir en dos empresas como correo principal si así se decide por política.
- **RB-2:** Solo usuarios con relación en empresa_usuarios pueden ver o editar los datos de la empresa.
- **RB-3:** Un contrato puede asociarse únicamente a un cliente
- **RB-4:** Un editor solo tiene permisos de lectura
- **RB-5:** Un administrador tiene acceso completo a operaciones de escritura, lectura, actualización y eliminación.




