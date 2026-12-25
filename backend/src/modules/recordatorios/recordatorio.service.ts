import { addHours } from 'date-fns';
import { HORAS_RECORDATORIO } from '../citas/cita.utils';
import type { NotificacionesService } from '../notificaciones';
import type { RecordatorioRepository } from './recordatorio.repository';

export class RecordatorioService {
  constructor(
    private repository: RecordatorioRepository,
    private notificaciones: Pick<
      NotificacionesService,
      'estaHabilitado' | 'enviarCitaRecordatorio'
    >
  ) {}

  /**
   * Envía los recordatorios de las citas activas de las próximas 24 horas.
   * Cada cita recibe uno solo; si el envío falla, se reintenta en la siguiente
   * ejecución. Devuelve cuántos se enviaron.
   */
  async enviarPendientes(): Promise<number> {
    if (!this.notificaciones.estaHabilitado()) return 0;

    const ahora = new Date();
    const citas = await this.repository.buscarPendientes(
      ahora,
      addHours(ahora, HORAS_RECORDATORIO)
    );
    let enviados = 0;

    for (const cita of citas) {
      if (!(await this.repository.reservar(cita.id, cita.fechaInicio))) continue;

      const { exito } = await this.notificaciones.enviarCitaRecordatorio({
        destinatario: cita.cliente.email!,
        nombreDestinatario: cita.cliente.nombre,
        numeroConfirmacion: cita.numeroConfirmacion,
        nombreTrabajadora: cita.trabajadora.nombre,
        fecha: cita.fechaInicio,
        servicios: cita.citaServicios.map(({ servicio }) => servicio.nombre),
      });

      if (exito) {
        enviados++;
      } else {
        await this.repository.liberar(cita.id);
      }
    }

    return enviados;
  }
}
