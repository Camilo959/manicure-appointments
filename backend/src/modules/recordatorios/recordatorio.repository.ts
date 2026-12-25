import prisma from '../../config/prisma';
import { ESTADOS_OCUPADOS } from '../../types/disponibilidad.types';

export class RecordatorioRepository {
  async buscarPendientes(desde: Date, hasta: Date) {
    return prisma.cita.findMany({
      where: {
        recordatorioPendiente: true,
        estado: { in: ESTADOS_OCUPADOS },
        fechaInicio: { gt: desde, lte: hasta },
        cliente: { email: { not: null } },
      },
      select: {
        id: true,
        fechaInicio: true,
        numeroConfirmacion: true,
        cliente: { select: { nombre: true, email: true } },
        trabajadora: { select: { nombre: true } },
        citaServicios: { select: { servicio: { select: { nombre: true } } } },
      },
      orderBy: { fechaInicio: 'asc' },
    });
  }

  /**
   * Marca el recordatorio como enviado antes de enviarlo. Devuelve false si otro
   * proceso se adelantó o si la cita cambió mientras tanto.
   */
  async reservar(id: string, fechaInicio: Date): Promise<boolean> {
    const { count } = await prisma.cita.updateMany({
      where: {
        id,
        fechaInicio,
        recordatorioPendiente: true,
        estado: { in: ESTADOS_OCUPADOS },
      },
      data: { recordatorioPendiente: false },
    });
    return count === 1;
  }

  async liberar(id: string): Promise<void> {
    await prisma.cita.update({ where: { id }, data: { recordatorioPendiente: true } });
  }
}
