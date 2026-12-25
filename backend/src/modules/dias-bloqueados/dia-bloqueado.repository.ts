import prisma from '../../config/prisma';
import { ESTADOS_OCUPADOS } from '../../types/disponibilidad.types';
import { fechaParaColumnaDate } from '../../utils/fecha.utils';

export class DiaBloqueadoRepository {
  async listar() {
    return prisma.diaBloqueado.findMany({ orderBy: { fecha: 'asc' } });
  }

  async buscarPorId(id: string) {
    return prisma.diaBloqueado.findUnique({ where: { id } });
  }

  async buscarPorFecha(fecha: string) {
    return prisma.diaBloqueado.findUnique({ where: { fecha: fechaParaColumnaDate(fecha) } });
  }

  async crear(fecha: string, motivo?: string) {
    return prisma.diaBloqueado.create({ data: { fecha: fechaParaColumnaDate(fecha), motivo } });
  }

  async eliminar(id: string) {
    await prisma.diaBloqueado.delete({ where: { id } });
  }

  async contarCitasActivas(desde: Date, hasta: Date) {
    return prisma.cita.count({
      where: {
        estado: { in: ESTADOS_OCUPADOS },
        fechaInicio: { gte: desde, lt: hasta },
      },
    });
  }
}
