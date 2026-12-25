# Manicure Appointments - Sistema de Gestión de Citas

## Descripción del Proyecto

Sistema backend completo para la gestión de citas en un salón de manicure. Permite a los clientes agendar citas de forma pública, mientras que las administradoras y trabajadoras gestionan servicios, disponibilidad y estado de las citas desde un panel autenticado.

El sistema está desarrollado en **TypeScript** con **Express.js 5** y **PostgreSQL** (vía Prisma ORM), implementando autenticación JWT, control de acceso por roles, notificaciones por correo electrónico, validación exhaustiva de datos y protección contra condiciones de carrera mediante transacciones serializables.

Toda la interfaz del backend (mensajes de error, validaciones, formatos de fecha y moneda) está localizada en **español (Colombia)**.

---

## Objetivos

- Ofrecer un endpoint público para que los clientes agenden citas sin necesidad de registro.
- Permitir cuentas opcionales de cliente para autogestión (perfil e historial) sin romper el flujo público.
- Garantizar integridad de los datos: evitar solapamiento de citas, validar horarios laborales y días bloqueados.
- Proveer un sistema de roles (ADMIN / TRABAJADORA / CLIENTE) con permisos diferenciados.
- Enviar notificaciones por correo electrónico al crear, confirmar o cancelar citas.
- Mantener una arquitectura limpia, modular y testeada con cobertura de pruebas unitarias e integración.

---

## Funcionalidades

### Autenticación y Autorización
- El módulo `auth` quedó enfocado en autenticación: login, validación de token y endpoint `/auth/me`.
- La creación de personal se centralizó en el módulo `usuarios` (`POST /api/usuarios`, solo ADMIN).
- La creación de cuentas de cliente se centralizó en el módulo `clientes` (`POST /api/clientes/register`, público).
- Login con email/password → JWT con expiración configurable (por defecto 7 días).
- **Cierre de sesión**: `logout` invalida solo el token usado. Desactivar a una trabajadora o cambiarle la contraseña cierra todas sus sesiones. Un token cerrado responde `401 SESSION_REVOKED`.
- Middleware de autenticación (`authenticate`) y autorización por roles (`requireAdmin`, `requireStaff`, `requireCliente`).
- Contraseñas hasheadas con bcrypt (salt rounds configurables).
- Requisitos de contraseña: mínimo 8 caracteres, mayúscula, minúscula y dígito.

### Gestión de Usuarios (Módulo `usuarios`)
- Alta de personal del negocio (ADMIN y TRABAJADORA) mediante endpoint protegido para ADMIN.
- Creación transaccional:
  - Si `rol = ADMIN`: crea solo `User`.
  - Si `rol = TRABAJADORA`: crea `User + Trabajadora`.
- Validación de email único y password fuerte.
- Se agregó manejo de errores tipados para este módulo en el middleware global.

### Gestión de Citas (Módulo `citas`)
- **Agendamiento público** (`POST /api/citas`): cualquier persona puede agendar sin autenticarse.
  - Recibe: nombre del cliente, teléfono, email (opcional), trabajadora, fecha, hora de inicio y lista de servicios.
  - Devuelve: datos de la cita con número de confirmación (`YYYYMMDD-XXXX`) y token de cancelación.
  - Si el teléfono ya existe, la cita se asocia a ese cliente sin modificar ni mostrar sus datos. Los emails van a la dirección guardada.
- **Confirmar y cancelar por id**: solo personal (ADMIN o cualquier TRABAJADORA). El cliente cancela con el enlace de su email, con 24 horas de anticipación.
- **Consulta** (`GET /api/citas`, personal): filtros `desde`, `hasta` (ambos incluidos), `estado`, `trabajadoraId`, `pagina` y `limite`.
- **Reprogramar**: aplica las mismas validaciones que agendar, conserva duración y precio, deja la cita en `REPROGRAMADA` (se puede volver a confirmar) y avisa al cliente por email.
- **Completar / no asistió**: solo cuando la cita ya comenzó.
- **Zona horaria**: fechas y horas se interpretan en `ConfiguracionHoraria.zonaHoraria`; la API devuelve instantes en UTC.
- **Validaciones temporales**: no se permiten citas en el pasado, fuera del máximo de anticipación, en días bloqueados, ni fuera del horario laboral configurado en BD.
- **Detección de conflictos**: transacción `SERIALIZABLE` con bloqueo `FOR UPDATE` para prevenir solapamiento de horarios.
- **Estados de cita**: `PENDIENTE`, `CONFIRMADA`, `CANCELADA`, `REPROGRAMADA`, `COMPLETADA`, `NO_ASISTIO`.
- **Disponibilidad** (`GET /api/disponibilidad`): consulta de slots disponibles usando la misma configuración horaria persistida que agendamiento (ventana, intervalo y máximo de anticipación).

### Documentación interactiva
- `http://localhost:3000/api/docs` permite ver y probar todas las rutas; `/api/docs/openapi.json` es el documento OpenAPI, útil para generar el cliente del frontend. No se publica con `NODE_ENV=production`.
- Los datos de entrada salen de los esquemas Zod. Una ruta nueva se agrega en `src/docs/openapi.ts`: un test falla si falta o si su acceso no coincide con el real. Las respuestas exitosas no están descritas campo por campo.

### Logs
- Una línea JSON por evento con `pino` (`src/config/logger.ts`); `npm run dev` los muestra en formato legible. En los tests están apagados.
- Cada petición deja una línea con id, método, ruta, estado, duración, usuario y código de error. El id también va en el encabezado `X-Request-Id`.
- Se registran ids, nunca nombres, emails, teléfonos, contraseñas ni tokens. La ruta se guarda sin la consulta y sin el token de cancelación.

### Estadísticas (Módulo `estadisticas`)
- `GET /api/estadisticas?desde=2026-03-01&hasta=2026-03-31`, solo ADMIN. Ambas fechas incluidas, en la zona del negocio; sin fechas usa el mes actual. Máximo 366 días.
- **Ingresos reales**: citas `COMPLETADA`. **Ingresos esperados**, aparte: citas pendientes, confirmadas y reprogramadas.
- **Tasa de inasistencia**: `NO_ASISTIO` sobre las citas ya cerradas (completadas y no asistidas), de 0 a 1.
- Los desgloses por día, trabajadora y servicio (los 5 más pedidos) no cuentan las canceladas, y sus ingresos son solo los reales. Los días sin citas no aparecen.

### Días Bloqueados (Módulo `dias-bloqueados`)
- El ADMIN bloquea y desbloquea días; el personal los consulta (`desde` omite los anteriores a esa fecha).
- Bloquear un día no cancela sus citas: la respuesta incluye `citasActivas` para reprogramarlas o cancelarlas.

### Límite de Peticiones
- Por IP: login (10 fallidos cada 15 min), registro de clientes (10 por hora), agendar y cancelar por enlace (20 cada 15 min).
- Al superarlo responde `429 RATE_LIMIT`. El conteo vive en memoria, válido para una sola instancia de la API.

### Gestión de Servicios (Módulo `servicios`)
- CRUD completo (solo ADMIN).
- Validación de nombre único y rango de duración (hasta 480 min).
- Activación/desactivación (soft-delete) vía `PATCH /api/servicios/:id/estado`.

### Gestión de Trabajadoras (Módulo `trabajadoras`)
- CRUD completo (solo ADMIN).
- Relación 1-1 con User (cada trabajadora tiene cuenta de acceso).
- Conteo de citas por trabajadora en listado.
- Soft-delete con protección: no se puede desactivar la última trabajadora activa.
- Protección contra eliminación de trabajadoras con citas activas.
- `POST /api/trabajadoras` se mantiene por compatibilidad operativa, pero el flujo canónico de alta de personal es `POST /api/usuarios`.

### Gestión de Clientes (Módulo `clientes`)
- Soporta cuenta opcional de cliente sin afectar el agendamiento público.
- Registro de cuenta: `POST /api/clientes/register`.
  - Crea `User` con rol `CLIENTE`.
  - Si existe un `Cliente` con el teléfono y sin cuenta, lo vincula (`Cliente.userId`).
  - Si ese `Cliente` ya tiene cuenta, responde conflicto.
- Perfil autenticado: `GET /api/clientes/me` (rol `CLIENTE`).
- Historial autenticado: `GET /api/clientes/me/citas` (rol `CLIENTE`).
- `POST /api/citas` crea el `Cliente` si el teléfono es nuevo; nunca modifica uno existente.

### Notificaciones por Email (Módulo `notificaciones`)
- Integración con **Resend** como proveedor de email.
- Cinco tipos de notificación con plantillas HTML:
  - `CITA_CREADA` – al agendar una cita.
  - `CITA_CONFIRMADA` – al confirmar una cita.
  - `CITA_CANCELADA` – al cancelar una cita.
  - `CITA_REPROGRAMADA` – al reprogramar una cita.
  - `CITA_RECORDATORIO` – 24 horas antes de la cita.
- **Recordatorios**: el servidor revisa cada 15 minutos las citas activas (pendientes, confirmadas y reprogramadas) de las próximas 24 horas. Envía uno por cita y reintenta si falla. No se envía si la cita se agendó o movió con menos de 24 horas. Requiere que el proceso de la API esté siempre encendido.
- Degradación elegante: si la API key no está configurada, registra advertencia pero no bloquea el flujo.
- Envío asíncrono: no bloquea la respuesta al cliente.
- Formato localizado: fechas en español, precios en pesos colombianos (COP).

### Manejo de Errores
- Clases de error tipadas con códigos HTTP específicos:
  - `TrabajadoraNoDisponibleError` (400), `ServicioNoDisponibleError` (400), `FechaEnPasadoError` (400)
  - `HorarioNoDisponibleError` (409), `SolapamientoCitaError` (409), `DiaBloqueadoError` (400)
  - `NotFoundError` (404), `ConflictError` (409), `UnauthorizedError` (401), `ForbiddenError` (403)
- Middleware global `errorHandler` que captura todas las excepciones y devuelve respuestas consistentes.

### Validación de Datos
- Esquemas **Zod** para todos los endpoints.
- Middleware `validate` que valida body, query y params automáticamente.
- Validaciones específicas: formato de teléfono colombiano (`+57 3XXXXXXXXX`), formato de fecha (`YYYY-MM-DD`), formato de hora (`HH:mm`), UUIDs.

---

## Arquitectura

### Stack Tecnológico

| Capa            | Tecnología                        |
|-----------------|-----------------------------------|
| Runtime         | Node.js + TypeScript              |
| Framework       | Express.js 5.x                    |
| Base de datos   | PostgreSQL                        |
| ORM             | Prisma 7.3 + @prisma/adapter-pg   |
| Autenticación   | JWT (jsonwebtoken, HS256)         |
| Hashing         | bcryptjs                          |
| Validación      | Zod 4.x                           |
| Email           | Resend                            |
| Fechas          | date-fns                          |
| Testing         | Jest 30.x + Supertest             |
| Dev Server      | ts-node-dev                       |

### Patrón de Arquitectura: 3 Capas

```
┌─────────────────────────────────────────────┐
│                  Routes                      │  ← Definición de rutas + middleware
├─────────────────────────────────────────────┤
│               Controllers                    │  ← Manejo HTTP (req/res)
├─────────────────────────────────────────────┤
│                Services                      │  ← Lógica de negocio
├─────────────────────────────────────────────┤
│              Repositories                    │  ← Acceso a datos (Prisma)
├─────────────────────────────────────────────┤
│            PostgreSQL (Prisma)               │  ← Base de datos
└─────────────────────────────────────────────┘
```

### Modelo de Datos

```
        User 1──1 Trabajadora 1──M Cita M──M Servicio
         │                           │         (vía CitaServicio)
         │                           │
         └──1 Cliente────────────────┘

DiaBloqueado (independiente)
```

**Modelos principales:**

| Modelo         | Campos clave                                                                 |
|----------------|------------------------------------------------------------------------------|
| `User`         | id, nombre, email, password, rol (ADMIN/TRABAJADORA/CLIENTE), activo         |
| `Trabajadora`  | id, nombre, activa, userId (FK → User)                                       |
| `Cliente`      | id, nombre, telefono (unique), email, userId? (FK unique → User)             |
| `Servicio`     | id, nombre, duracionMinutos, precio, activo                                  |
| `Cita`         | id, fechaInicio, fechaFin, estado, duracionTotal, precioTotal, numeroConfirmacion, tokenCancelacion, clienteId, trabajadoraId |
| `CitaServicio` | id, citaId, servicioId, precioUnitario                                       |
| `DiaBloqueado` | id, fecha (unique), motivo                                                   |
| `ConfiguracionHoraria` | horaApertura, horaCierre, duracionMaximaCitaMinutos, intervaloSlotsMinutos, maxDiasAnticipacion, zonaHoraria, activa |

### Estructura de Carpetas

```
backend/
├── src/
│   ├── app.ts                    # Configuración de Express
│   ├── server.ts                 # Punto de entrada
│   ├── config/
│   │   ├── env.ts                # Variables de entorno
│   │   └── prisma.ts             # Cliente Prisma
│   ├── middlewares/
│   │   ├── auth.middleware.ts     # Autenticación JWT
│   │   ├── error.middleware.ts    # Manejo global de errores
│   │   ├── role.middleware.ts     # Autorización por roles
│   │   └── validate.middleware.ts # Validación Zod
│   ├── types/                    # Tipos compartidos
│   ├── utils/                    # Utilidades (JWT, etc.)
│   ├── modules/
│   │   ├── auth/                 # Autenticación (login / me / logout)
│   │   ├── citas/                # Agendamiento y disponibilidad
│   │   ├── dias-bloqueados/      # Días sin atención
│   │   ├── estadisticas/         # Citas e ingresos por periodo
│   │   ├── recordatorios/        # Aviso 24 horas antes de la cita
│   │   ├── servicios/            # CRUD de servicios
│   │   ├── usuarios/             # Gestión de personal (ADMIN/TRABAJADORA)
│   │   ├── trabajadoras/         # CRUD de trabajadoras
│   │   ├── clientes/             # Cuenta opcional de cliente (register/me/me-citas)
│   │   └── notificaciones/       # Emails con Resend
│   └── __tests__/
│       ├── integration/          # Tests de integración
│       ├── unit/                 # Tests unitarios
│       └── setup/                # Configuración de tests
├── prisma/
│   ├── schema.prisma             # Esquema de base de datos
│   ├── seed.ts                   # Datos semilla
│   └── migrations/               # Migraciones
├── generated/                    # Cliente Prisma generado
├── jest.config.js
├── tsconfig.json
└── package.json
```

### Endpoints de la API

> Todos los listados aceptan `pagina` (1 por defecto) y `limite` (20 por defecto, máximo 100), y responden además `total`, `pagina` y `limite`.

| Método   | Ruta                              | Acceso       | Descripción                          |
|----------|-----------------------------------|--------------|--------------------------------------|
| `GET`    | `/health`                         | Público      | Health check                         |
| `GET`    | `/api/docs`                       | Público (no en producción) | Documentación interactiva |
| `POST`   | `/api/auth/login`                 | Público      | Iniciar sesión                       |
| `GET`    | `/api/auth/me`                    | Autenticado  | Obtener usuario actual               |
| `POST`   | `/api/auth/logout`                | Autenticado  | Cerrar la sesión del dispositivo     |
| `POST`   | `/api/usuarios`                   | ADMIN        | Crear usuario de staff (ADMIN/TRABAJADORA) |
| `POST`   | `/api/clientes/register`          | Público      | Crear cuenta de cliente (rol CLIENTE) |
| `GET`    | `/api/clientes/me`                | CLIENTE      | Obtener perfil del cliente autenticado |
| `GET`    | `/api/clientes/me/citas`          | CLIENTE      | Consultar historial de citas propio |
| `GET`    | `/api/clientes`                   | Staff        | Listar y buscar clientes (`q`)       |
| `GET`    | `/api/clientes/:id`               | Staff        | Obtener cliente                      |
| `GET`    | `/api/clientes/:id/citas`         | Staff        | Historial de citas de un cliente     |
| `PATCH`  | `/api/clientes/:id`               | Staff        | Corregir nombre, teléfono o email    |
| `POST`   | `/api/citas`                      | Público      | Agendar cita                         |
| `GET`    | `/api/citas`                      | Staff        | Listar citas con filtros y paginación |
| `GET`    | `/api/citas/:id`                  | Staff        | Obtener cita                         |
| `PATCH`  | `/api/citas/:id/reprogramar`      | Staff        | Cambiar fecha, hora o trabajadora    |
| `PATCH`  | `/api/citas/:id/completar`        | Staff        | Marcar como completada               |
| `PATCH`  | `/api/citas/:id/no-asistio`       | Staff        | Marcar como no asistida              |
| `GET`    | `/api/dias-bloqueados`            | Staff        | Listar días bloqueados               |
| `POST`   | `/api/dias-bloqueados`            | ADMIN        | Bloquear un día                      |
| `DELETE` | `/api/dias-bloqueados/:id`        | ADMIN        | Desbloquear un día                   |
| `GET`    | `/api/estadisticas`               | ADMIN        | Citas e ingresos de un periodo       |
| `PATCH`  | `/api/citas/:id/confirmar`        | Staff        | Confirmar cita                       |
| `PATCH`  | `/api/citas/:id/cancelar`         | Staff        | Cancelar cita por id                 |
| `PATCH`  | `/api/citas/cancelar/:token`      | Público      | Cancelar cita por token              |
| `GET`    | `/api/disponibilidad`             | Público      | Consultar disponibilidad             |
| `POST`   | `/api/servicios`                  | ADMIN        | Crear servicio                       |
| `GET`    | `/api/servicios`                  | Público      | Listar servicios (inactivos solo para ADMIN) |
| `GET`    | `/api/servicios/:id`              | Staff        | Obtener servicio                     |
| `PUT`    | `/api/servicios/:id`              | ADMIN        | Actualizar servicio                  |
| `PATCH`  | `/api/servicios/:id/estado`       | ADMIN        | Cambiar estado de servicio           |
| `POST`   | `/api/trabajadoras`               | ADMIN        | Crear trabajadora (compatibilidad)   |
| `GET`    | `/api/trabajadoras`               | Público      | Listar trabajadoras (solo id y nombre fuera del staff) |
| `GET`    | `/api/trabajadoras/:id`           | ADMIN        | Obtener trabajadora                  |
| `PUT`    | `/api/trabajadoras/:id`           | ADMIN        | Actualizar trabajadora               |
| `PATCH`  | `/api/trabajadoras/:id/estado`    | ADMIN        | Cambiar estado de trabajadora        |
| `DELETE` | `/api/trabajadoras/:id`           | ADMIN        | Eliminar trabajadora (soft-delete)   |

> Nota operativa: `POST /api/auth/register` fue retirado para dejar `auth` únicamente como módulo de autenticación.

### Variables de Entorno

| Variable             | Descripción                           | Default        |
|----------------------|---------------------------------------|----------------|
| `NODE_ENV`           | Entorno (development / production)    | development    |
| `PORT`               | Puerto del servidor                   | 3000           |
| `DATABASE_URL`       | Cadena de conexión PostgreSQL         | —              |
| `JWT_SECRET`         | Clave secreta para JWT (≥32 chars)    | —              |
| `JWT_EXPIRES_IN`     | Expiración del token                  | 7d             |
| `BCRYPT_SALT_ROUNDS` | Rondas de hashing                     | 10             |
| `TRUST_PROXY`        | Cantidad de proxies delante de la API | 0              |
| `DATABASE_URL_TEST`  | Base exclusiva para tests (se vacía)  | —              |
| `LOG_LEVEL`          | Detalle de los logs                   | info           |
| `RESEND_API_KEY`     | API key de Resend (opcional)          | —              |
| `RESEND_FROM_EMAIL`  | Dirección de email remitente          | —              |

---

## Tareas Pendientes

### Alta Prioridad
- [ ] **Verificar el teléfono al registrarse**: `POST /api/clientes/register` vincula la cuenta al cliente que tenga ese teléfono sin comprobar que sea suyo, y da acceso a su historial de citas. Decisión: enviar un código por SMS y vincular la cuenta solo después de validarlo. Requiere un proveedor de pago (por elegir). Resolver antes de publicar.
- [ ] **Frontend**: la carpeta `frontend/` está vacía – implementar interfaz de usuario (formulario de agendamiento público, panel de administración).

### Media Prioridad
- [ ] **Unificar el formato de los teléfonos**: `3001234567` y `+573001234567` se guardan como clientes distintos. Hay que elegir un formato y decidir cómo unir los duplicados que ya existan.
- [ ] **Convergencia de onboarding**: evaluar retiro progresivo de `POST /api/trabajadoras` como ruta de compatibilidad y centralizar alta de staff en `POST /api/usuarios`.

### Baja Prioridad
- [ ] **Despliegue automático**: la integración continua (tipos y tests) ya corre en GitHub Actions; falta el despliegue.

---

## Scripts Disponibles

```bash
npm run dev           # Servidor de desarrollo con hot-reload
npm run build         # Compilar TypeScript
npm start             # Ejecutar build compilado
npm test              # Ejecutar tests
npm run test:watch    # Tests en modo watch
npm run test:ci       # Tests con cobertura (CI)
npm run prisma:seed   # Ejecutar datos semilla
npm run test:db       # Probar conexión a base de datos
```

---

## Registro de Cambios Operativos (Abril 2026)

- **PR1 - Staff + compatibilidad**:
  - Se creó el módulo `usuarios` con endpoint `POST /api/usuarios` para crear personal (`ADMIN` y `TRABAJADORA`).
  - Si el rol es `TRABAJADORA`, la creación de `User + Trabajadora` ocurre en una transacción.
  - Se mantuvo `POST /api/trabajadoras` por compatibilidad.

- **PR2 - Limpieza de auth**:
  - Se retiró `POST /api/auth/register`.
  - El módulo `auth` quedó enfocado en login, token, `/auth/me` y logout.
  - Se ajustaron pruebas de integración y documentación de módulos para reflejar el nuevo flujo canónico.

- **PR3 - Cuenta opcional de cliente**:
  - Se agregó el rol `CLIENTE` al sistema de autenticación/autorización.
  - Se creó el módulo `clientes` con endpoints:
    - `POST /api/clientes/register`
    - `GET /api/clientes/me`
    - `GET /api/clientes/me/citas`
  - Se extendió `/api/auth/me` para incluir `clienteId` cuando aplica.
  - Se actualizó el modelo para relación opcional `Cliente.userId` (1:1 con `User`).
  - Se añadieron pruebas de integración para `clientes` y cobertura de `auth/me` en usuarios `CLIENTE`.

## Plan para pruebas de APIs

Checklist corta, en orden recomendado, para validar el backend en 1 sesión (60-90 min) con Postman o Insomnia.

**Preparación (5 min)**
1. Levanta backend y confirma health: GET /health debe responder 200.
2. Ten una base de datos limpia o conocida (ideal con seed).
3. Define variables de colección: baseUrl, adminToken, clienteToken, trabajadoraId, servicioIds, citaId, tokenCancelacion.

**Orden recomendado por módulo**

**1) Auth (10 min)**
1. POST /api/auth/login con credenciales válidas de admin: debe devolver token.
2. GET /api/auth/me con token: debe devolver usuario autenticado.
3. POST /api/auth/login con password incorrecto: debe devolver 401.
4. GET /api/auth/me sin token: debe devolver 401.

**2) Usuarios (staff) (8 min)**
1. POST /api/usuarios como ADMIN creando TRABAJADORA: debe crear usuario y trabajadora.
2. POST /api/usuarios como ADMIN creando ADMIN: debe crear solo usuario.
3. POST /api/usuarios con email repetido: debe devolver 409.
4. POST /api/usuarios con token no ADMIN: debe devolver 403.

**3) Servicios (8 min)**
1. POST /api/servicios como ADMIN: crear 2-3 servicios.
2. GET /api/servicios como staff: listar activos.
3. PUT /api/servicios/:id como ADMIN: editar precio/duración.
4. PATCH /api/servicios/:id/estado como ADMIN: desactivar y validar que no aparezca como activo donde corresponda.
5. Crear servicio con nombre duplicado: debe devolver 409.

**4) Trabajadoras (8 min)**
1. GET /api/trabajadoras como staff: listar.
2. POST /api/trabajadoras como ADMIN (ruta compatibilidad): validar creación.
3. PATCH /api/trabajadoras/:id/estado como ADMIN: activar/desactivar.
4. Intentar desactivar última trabajadora activa: validar regla de negocio (error esperado).

**5) Clientes (10 min)**
1. POST /api/clientes/register público: crear cuenta cliente.
2. Login de cliente y guardar clienteToken.
3. GET /api/clientes/me con clienteToken: perfil correcto.
4. GET /api/clientes/me/citas con clienteToken: historial (vacío al inicio o con datos).
5. Repetir register con teléfono ya vinculado: validar conflicto 409.

**6) Disponibilidad (8 min)**
1. GET /api/disponibilidad (público) con parámetros válidos (fecha, trabajadora, servicios): devolver slots.
2. Probar fecha inválida, hora inválida o UUID inválido: devolver 400.
3. Probar día bloqueado: no debe ofrecer disponibilidad.

**7) Citas (crítico) (15-20 min)**
1. POST /api/citas público con datos válidos: crear cita, guardar citaId y tokenCancelacion.
2. POST /api/citas con hora fuera de jornada: 400.
3. POST /api/citas en pasado: 400.
4. POST /api/citas que solape otra cita: 409.
5. PATCH /api/citas/:id/confirmar con token de staff: estado cambia correctamente (sin token: 401).
6. PATCH /api/citas/:id/cancelar con token de staff: estado CANCELADA (sin token: 401).
7. Crear otra cita y cancelar por token: PATCH /api/citas/cancelar/:token.
8. Reintentar confirmar/cancelar una cita ya cancelada: validar comportamiento esperado y mensaje.

**8) Permisos y seguridad transversal (5-8 min)**
1. Endpoints ADMIN con token CLIENTE o sin token: 403/401 según corresponda.
2. Validar que errores mantengan formato consistente (success, message, data o estructura definida).
3. Probar payloads incompletos en módulos clave: debe responder 400 con detalles útiles.

**Casos críticos que no debes saltar**
1. Solapamiento de citas (doble reserva misma franja/trabajadora).
2. Disponibilidad vs cita real (si un slot aparece libre, debe poder agendarse).
3. Reglas de estado (confirmar/cancelar transiciones válidas).
4. Autorización por rol (ADMIN vs STAFF vs CLIENTE).
5. Registro cliente con teléfono ya existente.

**Criterio de “listo para frontend”**
1. Todos los flujos felices pasan de punta a punta.
2. Todos los casos críticos arriba responden con código y mensaje correcto.
3. No hay errores 500 inesperados en escenarios de validación/negocio.
4. Quedan documentados los payloads finales que realmente usa tu frontend.

Si quieres, te preparo en el siguiente mensaje una colección base de Postman (lista de requests en orden, con variables) para ejecutar esta checklist más rápido.