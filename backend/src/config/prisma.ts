/**
 * Cliente de Prisma
 */

import "dotenv/config";
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../../generated/prisma/client';
import { logger } from './logger';

const connectionString = `${process.env.DATABASE_URL}`

const adapter = new PrismaPg({ connectionString })

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter,
    // El formato por defecto incluye en el mensaje los datos de la consulta
    errorFormat: process.env.NODE_ENV === 'production' ? 'minimal' : 'colorless',
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

/**
 * Conectar a la base de datos
 */
export async function connectDatabase(): Promise<void> {
  try {
    await prisma.$connect();
    logger.info('Base de datos conectada');
  } catch (error) {
    logger.error({ err: error }, 'No se pudo conectar a la base de datos');
    throw error;
  }
}

/**
 * Desconectar de la base de datos
 */
export async function disconnectDatabase(): Promise<void> {
  try {
    await prisma.$disconnect();
    logger.info('Base de datos desconectada');
  } catch (error) {
    logger.error({ err: error }, 'Error al desconectar la base de datos');
    throw error;
  }
}

/**
 * Verificar el estado de la conexión
 */
export async function checkDatabaseConnection(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch (error) {
    logger.error({ err: error }, 'La base de datos no responde');
    return false;
  }
}

export default prisma;