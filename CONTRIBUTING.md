# Guía de trabajo

Reglas compartidas del proyecto. Si una regla estorba, se cambia aquí primero; no se ignora.

## Ramas

- `main` siempre debe compilar y pasar los tests. No se hace commit directo: se llega por pull request.
- Una rama por tema, creada desde `main` actualizado, con nombre en minúsculas y guiones:

| Prefijo | Uso | Ejemplo |
|---|---|---|
| `feature/` | Funcionalidad nueva | `feature/clientes` |
| `fix/` | Corrección de errores | `fix/zona-horaria` |
| `docs/` | Solo documentación | `docs/guia-api` |
| `chore/` | Dependencias, configuración, CI | `chore/actualizar-prisma` |

## Commits

Formato `tipo: descripción`, en inglés, en imperativo, sin punto final y con 72 caracteres como máximo:

```
fix: compute availability in business time zone
```

- Tipos: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`.
- Un commit contiene un solo cambio lógico, junto con sus tests.
- Si el motivo no es evidente, se explica en el cuerpo del mensaje.
- Sin líneas de coautoría ni firmas de herramientas (`Co-Authored-By`, "Generated with...").
- Nunca se suben `.env`, credenciales ni datos reales de clientes.

## Antes de abrir un pull request

Desde `backend/`:

```bash
npm run typecheck
npm test
```

GitHub Actions ejecuta lo mismo en cada pull request; no se mezcla en rojo.

La descripción explica qué cambia, por qué y cómo probarlo. Si cambia la base de datos, `.env` o el contrato de la API, se indica de forma explícita.

## Código

- **Capas:** `routes → controller → service → repository`. Las reglas de negocio van en el service y Prisma solo se usa en el repository. `DisponibilidadService` es anterior a esta regla y todavía usa Prisma directamente.
- **Idioma:** dominio, mensajes de error y documentación en español.
- **Validación:** toda entrada pasa por un esquema Zod con el middleware `validate`.
- **Errores:** se lanzan clases tipadas (`CitaError`, `ServicioError`, etc.) con código HTTP y `code` estable. El frontend depende de `code`, no del mensaje.
- **Dependencias:** se agregan solo si ahorran trabajo real. `package-lock.json` siempre se versiona.

## Reglas del dominio

- **Fechas:** se guardan como instantes UTC. "Hoy", el horario laboral y los días bloqueados se calculan en la zona de `ConfiguracionHoraria.zonaHoraria`, con `src/utils/fecha.utils.ts`. No usar `getHours()`, `setHours()` ni `new Date('YYYY-MM-DD')` para lógica de agenda: dependen de la zona del servidor.
- **Dinero:** enteros en pesos colombianos (COP).
- **Teléfonos:** se guardan como `+573001234567`. Toda entrada usa `telefonoSchema`, de `src/utils/telefono.utils.ts`.
- **Citas:** ocupan horario los estados de `ESTADOS_OCUPADOS`. Todo cambio de horario verifica solapes dentro de una transacción `Serializable`.
- **Historial:** servicios y trabajadoras se desactivan, no se borran.

## Seguridad

- Toda ruta nueva requiere autenticación, salvo que se decida lo contrario y se documente en `backend/proyecto.md`.
- Lo que envía un visitante sin sesión nunca modifica datos de un cliente existente.
- Las respuestas públicas no incluyen emails, teléfonos ni datos guardados de otras personas.
- Los logs no contienen contraseñas, tokens ni cadenas de conexión, y las personas se identifican por su id. Se usa `src/config/logger.ts`, no `console`.

## Base de datos y tests

- Los cambios de esquema se hacen con `npx prisma migrate dev --name <nombre>`. No se edita una migración ya aplicada.
- Los tests **vacían tablas**. Usan únicamente `DATABASE_URL_TEST` y se niegan a arrancar si apunta a la misma base que `DATABASE_URL`.
- Cada corrección de un error incluye un test que falla sin ella.
- Los tests de integración cubren el caso feliz, los permisos (401/403) y las reglas de negocio.
