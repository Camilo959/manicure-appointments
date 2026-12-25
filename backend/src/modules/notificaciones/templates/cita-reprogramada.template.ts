import type { InputCitaReprogramada } from '../notificaciones.types';
import {
  escaparHTML,
  extraerHora,
  formatearFechaCompleta,
  generarLinkCancelacion,
} from '../notificaciones.utils';
import { generarEmailBase } from './base.template';

/**
 * Genera el HTML para el email de cita reprogramada
 */
export function generarEmailCitaReprogramada(datos: InputCitaReprogramada): string {
  const anterior = `${formatearFechaCompleta(datos.fechaAnterior)}, ${extraerHora(datos.fechaAnterior)}`;
  const nueva = `${formatearFechaCompleta(datos.fecha)}, ${extraerHora(datos.fecha)}`;

  return generarEmailBase(
    'Tu cita cambió de horario',
    `
        <p style="margin: 0 0 20px;">Hola <strong>${escaparHTML(datos.nombreDestinatario)}</strong>, estos son los nuevos datos de tu cita:</p>
        <p style="margin: 0; color: #999999; text-decoration: line-through;">${anterior}</p>
        <p style="margin: 0 0 20px; font-size: 20px;"><strong>${nueva}</strong></p>
        <p style="margin: 0;">Te atenderá: <strong>${escaparHTML(datos.nombreTrabajadora)}</strong></p>
        <p style="margin: 0 0 20px;">Número de confirmación: <strong>${datos.numeroConfirmacion}</strong></p>
        <p style="margin: 0;">¿No te sirve el nuevo horario? Puedes <a href="${generarLinkCancelacion(datos.tokenCancelacion)}" style="color: #dc3545;">cancelar la cita</a> con al menos 24 horas de anticipación.</p>
    `
  );
}
