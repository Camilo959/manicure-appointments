import dotenv from 'dotenv';

function identificarBase(url: string): string {
  const { hostname, port, pathname } = new URL(url);
  const host = ['localhost', '127.0.0.1', '[::1]'].includes(hostname) ? 'localhost' : hostname;
  return `${host}:${port || '5432'}${pathname}`;
}

/**
 * Hace que toda la aplicación use la base de tests.
 *
 * Los tests vacían tablas: si no hay una base exclusiva para ellos, se aborta
 * antes de abrir cualquier conexión. Debe ejecutarse antes de importar Prisma.
 */
export function prepararEntornoDeTest(): void {
  if (process.env.TEST_DB_AISLADA === 'true') return;

  dotenv.config({ quiet: true });
  const { DATABASE_URL, DATABASE_URL_TEST } = process.env;

  if (!DATABASE_URL_TEST) {
    throw new Error('DATABASE_URL_TEST no está definida. Ver backend/.env.example');
  }

  if (DATABASE_URL && identificarBase(DATABASE_URL) === identificarBase(DATABASE_URL_TEST)) {
    throw new Error(
      'DATABASE_URL_TEST apunta a la misma base que DATABASE_URL. ' +
        'Los tests vacían las tablas: usa una base exclusiva para ellos.'
    );
  }

  process.env.DATABASE_URL = DATABASE_URL_TEST;
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET ||= 'secreto-solo-para-tests-0123456789abcdef';
  process.env.RESEND_API_KEY = ''; // Nunca enviar emails reales desde los tests
  process.env.TEST_DB_AISLADA = 'true';
}

prepararEntornoDeTest();
