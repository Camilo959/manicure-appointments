import pino from 'pino';
import config from './env';

/**
 * Logger de la aplicación: una línea JSON por evento.
 *
 * Registrar ids (de la cita, del usuario, del cliente), no nombres, emails ni
 * teléfonos. `redact` es solo una segunda barrera para los secretos.
 */
export const logger = pino({
  level: config.logLevel,
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: ['password', 'token', 'tokenCancelacion', 'authorization'].flatMap((clave) => [
    clave,
    `*.${clave}`,
  ]),
});

export default logger;
