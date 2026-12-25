import { logger } from '../../config/logger';
import { notificacionesService } from '../notificaciones';
import { RecordatorioRepository } from './recordatorio.repository';
import { RecordatorioService } from './recordatorio.service';

const INTERVALO_MS = 15 * 60 * 1000;

/**
 * Revisa los recordatorios pendientes al arrancar y cada 15 minutos. Si el
 * servidor estuvo apagado, los envía al volver mientras la cita no haya pasado.
 */
export function iniciarRecordatorios(): NodeJS.Timeout {
  const service = new RecordatorioService(new RecordatorioRepository(), notificacionesService);
  let enCurso = false;

  const ejecutar = async () => {
    if (enCurso) return;
    enCurso = true;

    try {
      const enviados = await service.enviarPendientes();
      if (enviados > 0) logger.info({ enviados }, 'Recordatorios enviados');
    } catch (error) {
      logger.error({ err: error }, 'Error al enviar recordatorios');
    } finally {
      enCurso = false;
    }
  };

  void ejecutar();
  return setInterval(ejecutar, INTERVALO_MS);
}
