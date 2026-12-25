/**
 * Middleware de autenticación
 * 
 * Valida el token JWT y su sesión en las peticiones y adjunta
 * el usuario autenticado al objeto request
 */

import { Request, Response, NextFunction } from 'express';
import { authService } from '../modules/auth/auth.service';
import { extractTokenFromHeader, verifyToken, type DecodedToken } from '../utils/token.utils';

/**
 * Middleware para proteger rutas que requieren autenticación
 * 
 * Uso:
 * ```
 * router.get('/protected', authenticate, controller.method);
 * ```
 * 
 * Después de este middleware, `req.user` estará disponible
 */
export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractTokenFromHeader(req.headers.authorization);

  if (!token) {
    res.status(401).json({
      success: false,
      message: 'No se proporcionó token de autenticación',
      error: 'MISSING_TOKEN',
    });
    return;
  }

  let decoded: DecodedToken;

  try {
    decoded = verifyToken(token);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error de autenticación';

    res.status(401).json({
      success: false,
      message,
      error: message.includes('expirado') ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN',
    });
    return;
  }

  try {
    req.user = await authService.validarSesion(decoded);
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Autenticación opcional para rutas públicas que muestran más datos al personal.
 *
 * Sin header Authorization la petición sigue como anónima. Si se envía un token,
 * debe ser válido: así un token vencido responde 401 en lugar de degradar la
 * respuesta sin avisar.
 */
export function optionalAuthenticate(
  req: Request,
  res: Response,
  next: NextFunction
): void | Promise<void> {
  if (!req.headers.authorization) {
    next();
    return;
  }

  return authenticate(req, res, next);
}
