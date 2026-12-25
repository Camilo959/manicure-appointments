import type { InputCitaReprogramada } from '../notificaciones.types';
import {
  escaparHTML,
  extraerHora,
  formatearFechaCompleta,
  generarLinkCancelacion,
} from '../notificaciones.utils';

/**
 * Genera el HTML para el email de cita reprogramada
 */
export function generarEmailCitaReprogramada(datos: InputCitaReprogramada): string {
  const anterior = `${formatearFechaCompleta(datos.fechaAnterior)}, ${extraerHora(datos.fechaAnterior)}`;
  const nueva = `${formatearFechaCompleta(datos.fecha)}, ${extraerHora(datos.fecha)}`;

  return `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Cita Reprogramada</title>
</head>
<body style="margin: 0; padding: 40px 0; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f4f4f4; color: #333333;">
  <table role="presentation" align="center" style="width: 600px; max-width: 100%; border-collapse: collapse; background-color: #ffffff; border-radius: 8px;">
    <tr>
      <td style="padding: 32px 40px; background-color: #11998e; border-radius: 8px 8px 0 0; text-align: center;">
        <h1 style="margin: 0; color: #ffffff; font-size: 28px;">Tu cita cambió de horario</h1>
      </td>
    </tr>
    <tr>
      <td style="padding: 30px 40px; font-size: 16px; line-height: 1.6;">
        <p style="margin: 0 0 20px;">Hola <strong>${escaparHTML(datos.nombreDestinatario)}</strong>, estos son los nuevos datos de tu cita:</p>
        <p style="margin: 0; color: #999999; text-decoration: line-through;">${anterior}</p>
        <p style="margin: 0 0 20px; font-size: 20px;"><strong>${nueva}</strong></p>
        <p style="margin: 0;">Te atenderá: <strong>${escaparHTML(datos.nombreTrabajadora)}</strong></p>
        <p style="margin: 0 0 20px;">Número de confirmación: <strong>${datos.numeroConfirmacion}</strong></p>
        <p style="margin: 0;">¿No te sirve el nuevo horario? Puedes <a href="${generarLinkCancelacion(datos.tokenCancelacion)}" style="color: #dc3545;">cancelar la cita</a> con al menos 24 horas de anticipación.</p>
      </td>
    </tr>
    <tr>
      <td style="padding: 20px 40px; background-color: #f8f9fa; border-radius: 0 0 8px 8px; color: #999999; font-size: 12px; text-align: center;">
        Este es un correo automático, por favor no respondas a este mensaje.
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}
