/**
 * Repositorio de autenticación
 * 
 * Capa de acceso a datos para operaciones relacionadas con usuarios
 */

import prisma from '../../config/prisma';
import { User } from '../../../generated/prisma/client';


/**
 * Repositorio para operaciones de autenticación
 */
export class AuthRepository {
    /**
     * Buscar un usuario por email
     * 
     * @param email - Email del usuario
     * @returns Usuario encontrado o null
     */
    async findUserByEmail(email: string): Promise<User | null> {
        return prisma.user.findUnique({
            where: { email },
        });
    }

    /**
     * Buscar un usuario por ID
     * 
     * @param id - ID del usuario
     * @returns Usuario encontrado o null
     */
    async findUserById(id: string): Promise<User | null> {
        return prisma.user.findUnique({
            where: { id },
        });
    }

    /**
     * Datos necesarios para comprobar una sesión en cada petición
     */
    async buscarSesion(userId: string, sesionId: string) {
        const [usuario, sesionCerrada] = await Promise.all([
            prisma.user.findUnique({
                where: { id: userId },
                select: { rol: true, activo: true, versionSesion: true },
            }),
            prisma.sesionCerrada.findUnique({ where: { id: sesionId } }),
        ]);

        return { usuario, cerrada: sesionCerrada !== null };
    }

    /**
     * Registrar el cierre de una sesión y borrar los registros ya vencidos
     */
    async cerrarSesion(id: string, expiraEn: Date): Promise<void> {
        await prisma.$transaction([
            prisma.sesionCerrada.deleteMany({ where: { expiraEn: { lt: new Date() } } }),
            prisma.sesionCerrada.createMany({ data: { id, expiraEn }, skipDuplicates: true }),
        ]);
    }

    /**
     * Buscar un usuario activo por email
     * 
     * Solo retorna usuarios con activo = true
     * 
     * @param email - Email del usuario
     * @returns Usuario activo encontrado o null
     */
    async findActiveUserByEmail(email: string): Promise<User | null> {
        return prisma.user.findFirst({
            where: {
                email,
                activo: true,
            },
        });
    }

    /**
     * Buscar un usuario con su trabajadora asociada
     * 
     * Útil para obtener información completa de una trabajadora
     * 
     * @param userId - ID del usuario
     * @returns Usuario con trabajadora o null
     */
    async findUserWithTrabajadora(userId: string) {
        return prisma.user.findUnique({
            where: { id: userId },
            include: {
                trabajadora: true,
            },
        });
    }

    /**
     * Buscar un usuario con su cliente asociado
     *
     * Útil para exponer el `clienteId` en respuestas de perfil autenticado
     *
     * @param userId - ID del usuario
     * @returns Usuario con cliente o null
     */
    async findUserWithCliente(userId: string) {
        return prisma.user.findUnique({
            where: { id: userId },
            include: {
                cliente: true,
            },
        });
    }

}

// Exportar instancia única del repositorio
export const authRepository = new AuthRepository();