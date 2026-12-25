import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { Logger } from 'pino';
import { logger } from '../config/logger';

/**
 * La URL puede contener el token de cancelación, y la consulta, datos personales
 * de una búsqueda: ninguno de los dos debe llegar al log.
 */
function rutaSegura(url: string): string {
  return url.split('?')[0].replace(/(\/citas\/cancelar\/).+/, '$1[oculto]');
}

/**
 * Registra una línea por petición al terminar de responderla. El id también va en
 * el encabezado `X-Request-Id`, para poder buscar en el log un error reportado.
 */
export function registrarPeticiones(registro: Logger = logger) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const inicio = performance.now();
    const id = randomUUID();
    res.setHeader('X-Request-Id', id);

    res.on('close', () => {
      const error = res.locals.error as (Error & { code?: string }) | undefined;
      const falla = res.statusCode >= 500;
      const datos = {
        id,
        metodo: req.method,
        ruta: rutaSegura(req.originalUrl),
        estado: res.statusCode,
        ms: Math.round(performance.now() - inicio),
        usuarioId: req.user?.userId,
        codigo: error?.code,
        // Un error esperado (4xx) queda descrito por su código; su mensaje puede
        // incluir datos personales.
        ...(falla && { err: error }),
        ...(!res.writableFinished && { interrumpida: true }),
      };

      if (falla) {
        registro.error(datos, 'Petición fallida');
      } else {
        registro.info(datos, 'Petición atendida');
      }
    });

    next();
  };
}
