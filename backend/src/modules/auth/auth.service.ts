/**
 * Servicio de autenticación
 * 
 * Contiene la lógica de negocio para autenticación y autorización
 */

import bcrypt from 'bcryptjs';
import { authRepository } from './auth.repository';
import { generateToken, type DecodedToken } from '../../utils/token.utils';
import type { AuthUser } from '../../types/express';
import { LoginInput } from './auth.validation';
import {
    CredencialesInvalidasError,
    SesionCerradaError,
    UsuarioInactivoError,
    UsuarioNoEncontradoError,
} from './auth.errors';

/**
 * Respuesta exitosa de login
 */
export interface LoginResponse {
    user: {
        id: string;
        nombre: string;
        email: string;
        rol: 'ADMIN' | 'TRABAJADORA' | 'CLIENTE';
    };
    token: string;
}

/**
 * Servicio para operaciones de autenticación
 */
export class AuthService {
    /**
     * Iniciar sesión con email y contraseña
     * 
     * @param credentials - Email y contraseña del usuario
     * @returns Información del usuario y token JWT
     * @throws Error si las credenciales son inválidas
     */
    async login(credentials: LoginInput): Promise<LoginResponse> {
        const { email, password } = credentials;

        // 1. Buscar usuario activo por email
        const user = await authRepository.findActiveUserByEmail(email);

        if (!user) {
            throw new CredencialesInvalidasError();
        }

        // 2. Verificar contraseña
        const isPasswordValid = await this.verifyPassword(password, user.password);

        if (!isPasswordValid) {
            throw new CredencialesInvalidasError();
        }

        // 3. Generar token JWT
        const token = generateToken({
            userId: user.id,
            rol: user.rol,
            versionSesion: user.versionSesion,
        });

        // 4. Retornar información del usuario y token
        return {
            user: {
                id: user.id,
                nombre: user.nombre,
                email: user.email,
                rol: user.rol,
            },
            token,
        };
    }

    /**
     * Comprobar que la sesión de un token sigue vigente.
     *
     * Deja de estarlo con logout, al desactivar al usuario o al cambiar su
     * contraseña. El rol se toma de la base: el del token puede haber cambiado.
     */
    async validarSesion(token: DecodedToken): Promise<AuthUser> {
        // Tokens emitidos antes de que existiera el cierre de sesión
        if (!token.jti) {
            throw new SesionCerradaError();
        }

        const { usuario, cerrada } = await authRepository.buscarSesion(token.userId, token.jti);

        if (!usuario?.activo || cerrada || usuario.versionSesion !== token.versionSesion) {
            throw new SesionCerradaError();
        }

        return {
            userId: token.userId,
            rol: usuario.rol,
            sesion: { id: token.jti, expiraEn: new Date(token.exp * 1000) },
        };
    }

    /**
     * Cerrar solo la sesión del token usado; las de otros dispositivos siguen activas
     */
    async cerrarSesion({ sesion }: AuthUser): Promise<void> {
        await authRepository.cerrarSesion(sesion.id, sesion.expiraEn);
    }

    /**
     * Obtener información del usuario autenticado
     * 
     * @param userId - ID del usuario
     * @returns Información del usuario
     * @throws Error si el usuario no existe
     */
    async getAuthenticatedUser(userId: string) {
        const user = await authRepository.findUserById(userId);

        if (!user) {
            throw new UsuarioNoEncontradoError();
        }

        if (!user.activo) {
            throw new UsuarioInactivoError();
        }

        if (user.rol === 'TRABAJADORA') {
            const userWithTrabajadora = await authRepository.findUserWithTrabajadora(userId);

            if (!userWithTrabajadora) {
                throw new UsuarioNoEncontradoError();
            }

            return {
                id: userWithTrabajadora.id,
                nombre: userWithTrabajadora.nombre,
                email: userWithTrabajadora.email,
                rol: userWithTrabajadora.rol,
                activo: userWithTrabajadora.activo,
                ...(userWithTrabajadora.trabajadora && {
                    trabajadoraId: userWithTrabajadora.trabajadora.id,
                }),
            };
        }

        if (user.rol === 'CLIENTE') {
            const userWithCliente = await authRepository.findUserWithCliente(userId);

            if (!userWithCliente) {
                throw new UsuarioNoEncontradoError();
            }

            return {
                id: userWithCliente.id,
                nombre: userWithCliente.nombre,
                email: userWithCliente.email,
                rol: userWithCliente.rol,
                activo: userWithCliente.activo,
                ...(userWithCliente.cliente && {
                    clienteId: userWithCliente.cliente.id,
                }),
            };
        }

        return {
            id: user.id,
            nombre: user.nombre,
            email: user.email,
            rol: user.rol,
            activo: user.activo,
        };
    }

    /**
     * Verificar si una contraseña coincide con su hash
     * 
     * @param password - Contraseña en texto plano
     * @param hashedPassword - Contraseña encriptada
     * @returns true si coinciden, false si no
     */
    private async verifyPassword(password: string, hashedPassword: string): Promise<boolean> {
        return bcrypt.compare(password, hashedPassword);
    }

}

// Exportar instancia única del servicio
export const authService = new AuthService();