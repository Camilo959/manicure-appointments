# Contexto del proyecto

Sistema de citas para un salón de manicure en Colombia. `backend/` es una API con Express 5, TypeScript, Prisma 7 y PostgreSQL. `frontend/` todavía no existe.

- Reglas de ramas, commits, código, seguridad y tests: @CONTRIBUTING.md
- Funcionalidades, endpoints y tareas pendientes: `backend/proyecto.md`
- Detalle de cada módulo: `backend/src/modules/<modulo>/README.md`

## Comandos (desde `backend/`)

```bash
npm run dev         # servidor de desarrollo
npm run typecheck   # tipos, sin generar archivos
npm test            # todos los tests (requiere DATABASE_URL_TEST)
npx jest <ruta>     # una sola suite
```

## Al trabajar aquí

- Leer el módulo afectado antes de cambiarlo y seguir su estilo.
- Actualizar `backend/proyecto.md` y `backend/request/*.http` cuando cambie la API.
- Consultar antes de decidir reglas de negocio, borrar datos o hacer cambios de esquema destructivos.
- Hacer `push` solo cuando se pida.
