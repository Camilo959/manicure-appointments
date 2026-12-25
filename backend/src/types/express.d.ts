/**
 * Extensiones de tipos para Express
 * 
 * Este archivo extiende los tipos de Express para incluir
 * información del usuario autenticado en el objeto Request
 */

import { Request } from 'express';

/**
 * Usuario autenticado incluido en el request
 */
export interface AuthUser {
    userId: string;
    rol: 'ADMIN' | 'TRABAJADORA' | 'CLIENTE';
    /** Sesión del token usado en la petición */
    sesion: { id: string; expiraEn: Date };
}

/**
 * Extensión del tipo Request de Express
 */
declare global {
    namespace Express {
        interface Request {
            /**
             * Usuario autenticado (disponible después del middleware de auth)
             */
            user?: AuthUser;
        }
    }
}

export { };