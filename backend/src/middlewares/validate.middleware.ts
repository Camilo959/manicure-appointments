import type { Request, Response, NextFunction } from 'express';
import type { ZodObject } from 'zod';

/**
 * Middleware para validar requests con Zod.
 *
 * Reemplaza el body por el resultado: normalizado (trim, minúsculas) y sin los
 * campos que el esquema no declara.
 */
export const validate = (schema: ZodObject<any>) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { body } = await schema.parseAsync({
        body: req.body,
        query: req.query,
        params: req.params,
      });
      if (body !== undefined) req.body = body;
      next();
    } catch (error) {
      // ZodError: errorHandler responde 400 con el detalle por campo
      next(error);
    }
  };
};