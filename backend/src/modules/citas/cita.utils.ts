import { addHours, addMinutes, isAfter, isBefore } from 'date-fns';
import { formatearEnZona } from '../../utils/fecha.utils';

type ServicioCalculo = {
  duracionMinutos: number;
  precio: number;
};

/**
 * Calcula la duración total de los servicios
 */
export function calcularDuracionTotal(servicios: ServicioCalculo[]): number {
  return servicios.reduce((total, servicio) => total + servicio.duracionMinutos, 0);
}

/**
 * Calcula el precio total de los servicios
 */
export function calcularPrecioTotal(servicios: ServicioCalculo[]): number {
  return servicios.reduce((total, servicio) => total + Number(servicio.precio), 0);
}

/**
 * Valida que la fecha no esté en el pasado
 */
export function esFechaFutura(fechaInicio: Date): boolean {
  return isAfter(fechaInicio, new Date());
}

/**
 * Calcula la fecha fin sumando minutos a la fecha inicio
 */
export function calcularFechaFin(fechaInicio: Date, duracionMinutos: number): Date {
  return addMinutes(fechaInicio, duracionMinutos);
}

/**
 * Verifica si dos rangos de tiempo se solapan
 */
export function hayHorarioSolapado(
  inicio1: Date,
  fin1: Date,
  inicio2: Date,
  fin2: Date
): boolean {
  return isBefore(inicio1, fin2) && isAfter(fin1, inicio2);
}

/**
 * Formatea fecha para visualización
 */
export function formatearFecha(fecha: Date, zona: string): string {
  return formatearEnZona(fecha, zona, 'dd/MM/yyyy HH:mm');
}

/**
 * Genera un número de confirmación legible
 * Formato: YYYYMMDD-XXXX (fecha + 4 dígitos aleatorios)
 */
export function generarNumeroConfirmacion(zona: string): string {
  const fecha = formatearEnZona(new Date(), zona, 'yyyyMMdd');
  const random = Math.floor(1000 + Math.random() * 9000); // 4 dígitos
  return `${fecha}-${random}`;
}

export const HORAS_RECORDATORIO = 24;

/**
 * Una cita agendada o movida con menos anticipación no necesita recordatorio:
 * el cliente acaba de recibir un email con esos mismos datos.
 */
export function requiereRecordatorio(fechaInicio: Date): boolean {
  return fechaInicio > addHours(new Date(), HORAS_RECORDATORIO);
}
