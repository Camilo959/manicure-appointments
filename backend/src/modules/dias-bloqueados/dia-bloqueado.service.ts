import type { DiaBloqueado } from '../../../generated/prisma/client';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../../middlewares/error.middleware';
import { combinarFechaHora, fechaEnZona, sumarDias } from '../../utils/fecha.utils';
import type { CitaRepository } from '../citas/cita.repository';
import type { DiaBloqueadoRepository } from './dia-bloqueado.repository';
import type { CrearDiaBloqueadoInput, ListarDiasBloqueadosInput } from './dia-bloqueado.validation';

export class DiaBloqueadoService {
  constructor(
    private repository: DiaBloqueadoRepository,
    private citaRepository: CitaRepository
  ) {}

  async listar(filtros: ListarDiasBloqueadosInput) {
    const { dias, total } = await this.repository.listar(filtros);

    return {
      dias: dias.map((dia) => this.formatear(dia)),
      total,
      pagina: filtros.pagina,
      limite: filtros.limite,
    };
  }

  /**
   * Bloquea un día. No cancela las citas que ya existan: informa cuántas hay
   * para que el personal decida si las reprograma o las cancela.
   */
  async crear({ fecha, motivo }: CrearDiaBloqueadoInput) {
    const { zonaHoraria } = await this.citaRepository.obtenerConfiguracionHorarios();

    if (fecha < fechaEnZona(new Date(), zonaHoraria)) {
      throw new BadRequestError('No se puede bloquear una fecha pasada');
    }

    if (await this.repository.buscarPorFecha(fecha)) {
      throw new ConflictError('Ese día ya está bloqueado');
    }

    const dia = await this.repository.crear(fecha, motivo);
    const citasActivas = await this.repository.contarCitasActivas(
      combinarFechaHora(fecha, '00:00', zonaHoraria),
      combinarFechaHora(sumarDias(fecha, 1), '00:00', zonaHoraria)
    );

    return { ...this.formatear(dia), citasActivas };
  }

  async eliminar(id: string) {
    if (!(await this.repository.buscarPorId(id))) {
      throw new NotFoundError('Día bloqueado no encontrado');
    }

    await this.repository.eliminar(id);
  }

  private formatear(dia: DiaBloqueado) {
    return { id: dia.id, fecha: dia.fecha.toISOString().slice(0, 10), motivo: dia.motivo };
  }
}
