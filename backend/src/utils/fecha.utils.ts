import { TZDate } from '@date-fns/tz';
import { format } from 'date-fns';

/**
 * Utilidades de fecha para la agenda.
 *
 * Una fecha de calendario es un string `YYYY-MM-DD` y un instante es un `Date`.
 * La conversión entre ambos exige siempre la zona horaria del negocio, para no
 * depender de la zona del servidor.
 */

export const ZONA_HORARIA_POR_DEFECTO = 'America/Bogota';

/** Instante que corresponde a una fecha y hora (HH:mm) del negocio */
export function combinarFechaHora(fecha: string, hora: string, zona: string): Date {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const [horas, minutos] = hora.split(':').map(Number);
  return new Date(new TZDate(anio, mes - 1, dia, horas, minutos, zona).getTime());
}

/** Da formato a un instante en la zona indicada, con un patrón de date-fns */
export function formatearEnZona(instante: Date, zona: string, patron: string): string {
  return format(new TZDate(instante.getTime(), zona), patron);
}

/** Fecha de calendario (YYYY-MM-DD) de un instante en la zona indicada */
export function fechaEnZona(instante: Date, zona: string): string {
  return formatearEnZona(instante, zona, 'yyyy-MM-dd');
}

/** Suma días a una fecha de calendario */
export function sumarDias(fecha: string, dias: number): string {
  const resultado = fechaParaColumnaDate(fecha);
  resultado.setUTCDate(resultado.getUTCDate() + dias);
  return resultado.toISOString().slice(0, 10);
}

/** Convierte YYYY-MM-DD al valor que Prisma espera en columnas `@db.Date` */
export function fechaParaColumnaDate(fecha: string): Date {
  return new Date(`${fecha}T00:00:00.000Z`);
}

/** Convierte HH:mm a minutos desde la medianoche */
export function horaAMinutos(hora: string): number {
  const [horas, minutos] = hora.split(':').map(Number);
  return horas * 60 + minutos;
}
