# Manicure Appointments

Sistema de citas para un salón de manicure. Por ahora incluye solo el backend.

## Puesta en marcha

Requiere Node.js 22 o superior y PostgreSQL.

```bash
cd backend
npm ci
cp .env.example .env        # completar los valores
npx prisma generate
npx prisma migrate deploy
npm run prisma:seed         # datos de ejemplo, solo para desarrollo
npm run dev
```

La API queda en `http://localhost:3000`; `GET /health` confirma que responde. En `http://localhost:3000/api/docs` se pueden ver y probar todas las rutas.

## Tests

Usan una base aparte, porque la vacían en cada ejecución:

```bash
createdb manicure_appointments_test   # una sola vez
npm test
```

`DATABASE_URL_TEST` debe apuntar a esa base. No ejecutar dos veces los tests a la vez (por ejemplo, en la terminal y con la extensión Jest de VS Code): comparten la base y fallarían. Las migraciones se aplican solas al iniciar los tests.

## Documentación

- [Guía de trabajo](CONTRIBUTING.md): ramas, commits y convenciones
- [Proyecto](backend/proyecto.md): funcionalidades, endpoints y pendientes
