import { sumarDias } from '../../utils/fecha.utils';

/**
 * Indica si una fecha (YYYY-MM-DD) está dentro de los días de anticipación permitidos.
 * El último día de la ventana está incluido completo.
 */
export const validarFechaMaxima = (
  fecha: string,
  hoy: string,
  maxDiasAnticipacion: number
): boolean => fecha <= sumarDias(hoy, maxDiasAnticipacion);
