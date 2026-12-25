import type { Request, Response, NextFunction } from 'express';
import type { ZodObject } from 'zod';

/**
 * Middleware para validar requests con Zod
 */
export const validate = (schema: ZodObject<any>) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      await schema.parseAsync({
        body: req.body,
        query: req.query,
        params: req.params,
      });
      next();
    } catch (error) {
      // ZodError: errorHandler responde 400 con el detalle por campo
      next(error);
    }
  };
};