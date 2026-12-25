/**
 * Configuración centralizada de variables de entorno
 * 
 * Este archivo carga y valida todas las variables de entorno
 * necesarias para la aplicación.
 */

import dotenv from 'dotenv';

// Cargar variables de entorno (`quiet`: su aviso no es JSON y rompería el log)
dotenv.config({ quiet: true });

/**
 * Validar que una variable de entorno exista
 */
function getEnvVar(key: string, defaultValue?: string): string {
    const value = process.env[key] || defaultValue;

    if (!value) {
        throw new Error(`❌ Variable de entorno ${key} no está definida`);
    }

    return value;
}

/**
 * Configuración de la aplicación
 */
export const config = {
    // Entorno
    nodeEnv: getEnvVar('NODE_ENV', 'development'),
    port: parseInt(getEnvVar('PORT', '3000'), 10),
    // fatal, error, warn, info, debug, trace o silent
    logLevel: getEnvVar('LOG_LEVEL', process.env.NODE_ENV === 'test' ? 'silent' : 'info'),
    // Cantidad de proxies delante de la API. Sin esto, detrás de un proxy todos
    // los clientes compartirían IP y límite de peticiones.
    trustProxy: parseInt(getEnvVar('TRUST_PROXY', '0'), 10),

    // Base de datos
    databaseUrl: getEnvVar('DATABASE_URL'),

    // JWT
    jwt: {
        secret: getEnvVar('JWT_SECRET'),
        expiresIn: getEnvVar('JWT_EXPIRES_IN', '7d'),
    },

    // Bcrypt
    bcrypt: {
        saltRounds: parseInt(getEnvVar('BCRYPT_SALT_ROUNDS', '10'), 10),
    },

    // Resend
    resend: {
        apiKey: process.env.RESEND_API_KEY || '',
        fromEmail: process.env.RESEND_FROM_EMAIL || '',
    },
} as const;

/**
 * Validar configuración al inicio
 */
export function validateConfig(): void {
    // Validar JWT secret en producción
    if (config.nodeEnv === 'production' && config.jwt.secret.length < 32) {
        throw new Error('❌ JWT_SECRET debe tener al menos 32 caracteres en producción');
    }
}

export default config;