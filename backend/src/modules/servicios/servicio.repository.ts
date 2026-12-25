import prisma from '../../config/prisma';
import type { Prisma } from '../../../generated/prisma/client';
import { ESTADOS_OCUPADOS } from '../../types/disponibilidad.types';
import { aSkipTake, type Paginacion } from '../../utils/paginacion.utils';
import type { CrearServicioInput, ActualizarServicioInput } from './servicio.validation';

/**
 * Repositorio para operaciones de base de datos de Servicios
 */
export class ServicioRepository {
  /**
   * Crear un nuevo servicio
   */
  async crear(data: CrearServicioInput) {
    return await prisma.servicio.create({
      data: {
        nombre: data.nombre,
        duracionMinutos: data.duracionMinutos,
        precio: data.precio,
        activo: true,
      },
    });
  }

  /**
   * Buscar servicio por ID
   */
  async buscarPorId(id: string) {
    return await prisma.servicio.findUnique({
      where: { id },
    });
  }

  /**
   * Buscar servicio por nombre (para evitar duplicados)
   */
  async buscarPorNombre(nombre: string) {
    return await prisma.servicio.findFirst({
      where: {
        nombre: {
          equals: nombre,
          mode: 'insensitive', // Case insensitive
        },
      },
    });
  }

  /**
   * Listar servicios por nombre, con el total para paginar
   */
  async listar(where: Prisma.ServicioWhereInput, paginacion: Paginacion) {
    const [servicios, total] = await prisma.$transaction([
      prisma.servicio.findMany({
        where,
        orderBy: [{ nombre: 'asc' }, { id: 'asc' }],
        ...aSkipTake(paginacion),
      }),
      prisma.servicio.count({ where }),
    ]);

    return { servicios, total };
  }

  /**
   * Actualizar un servicio
   */
  async actualizar(id: string, data: ActualizarServicioInput) {
    return await prisma.servicio.update({
      where: { id },
      data,
    });
  }

  /**
   * Cambiar estado de un servicio (soft delete)
   */
  async cambiarEstado(id: string, activo: boolean) {
    return await prisma.servicio.update({
      where: { id },
      data: { activo },
    });
  }

  /**
   * Contar servicios activos
   */
  async contarActivos() {
    return await prisma.servicio.count({
      where: { activo: true },
    });
  }

  /**
   * Verificar si un servicio tiene citas futuras activas
   */
  async tieneCitasFuturas(id: string): Promise<boolean> {
    const count = await prisma.citaServicio.count({
      where: {
        servicioId: id,
        cita: {
          estado: { in: ESTADOS_OCUPADOS },
          fechaInicio: { gt: new Date() },
        },
      },
    });

    return count > 0;
  }
}