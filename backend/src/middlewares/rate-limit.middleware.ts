import { rateLimit, type Options } from 'express-rate-limit';
import { config } from '../config/env';
import { AppError } from './error.middleware';

const MINUTO = 60 * 1000;

/**
 * Limita las peticiones por IP. El conteo vive en memoria: si la API llega a
 * correr en varias instancias, hará falta un almacén compartido.
 */
export function crearLimitador(opciones: Partial<Options>) {
  return rateLimit({
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new AppError('Demasiadas solicitudes. Intenta más tarde.', 429, 'RATE_LIMIT'));
    },
    ...opciones,
  });
}

// Los tests hacen muchas peticiones seguidas desde la misma IP
const skip = () => config.nodeEnv === 'test';

/** Solo cuentan los intentos fallidos */
export const limitarLogin = crearLimitador({
  windowMs: 15 * MINUTO,
  limit: 10,
  skipSuccessfulRequests: true,
  skip,
});

export const limitarRegistro = crearLimitador({ windowMs: 60 * MINUTO, limit: 10, skip });

export const limitarAgendamiento = crearLimitador({ windowMs: 15 * MINUTO, limit: 20, skip });

export const limitarCancelacion = crearLimitador({ windowMs: 15 * MINUTO, limit: 20, skip });
