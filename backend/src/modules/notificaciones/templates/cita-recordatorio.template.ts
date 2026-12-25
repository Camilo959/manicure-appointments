import type { InputCitaRecordatorio } from '../notificaciones.types';
import { escaparHTML, extraerHora, formatearFechaCompleta } from '../notificaciones.utils';
import { generarEmailBase } from './base.template';

/**
 * Genera el HTML del recordatorio. No incluye el enlace de cancelación porque
 * exige 24 horas de anticipación y a esta altura ya no funcionaría.
 */
export function generarEmailCitaRecordatorio(datos: InputCitaRecordatorio): string {
  const servicios = datos.servicios.map((nombre) => escaparHTML(nombre)).join(', ');

  return generarEmailBase(
    'Te esperamos pronto',
    `
        <p style="margin: 0 0 20px;">Hola <strong>${escaparHTML(datos.nombreDestinatario)}</strong>, te recordamos tu cita:</p>
        <p style="margin: 0 0 20px; font-size: 20px;"><strong>${formatearFechaCompleta(datos.fecha)}, ${extraerHora(datos.fecha)}</strong></p>
        <p style="margin: 0;">Servicios: <strong>${servicios}</strong></p>
        <p style="margin: 0;">Te atenderá: <strong>${escaparHTML(datos.nombreTrabajadora)}</strong></p>
        <p style="margin: 0 0 20px;">Número de confirmación: <strong>${datos.numeroConfirmacion}</strong></p>
        <p style="margin: 0;">Si no puedes asistir, avísanos lo antes posible.</p>
    `
  );
}
