/**
 * ================================================
 * TIPOS Y ENUMS DEL MÓDULO DE NOTIFICACIONES
 * ================================================
 * 
 * Definiciones centralizadas para el sistema de
 * notificaciones por email
 */

/**
 * Tipos de notificaciones soportadas
 */
export enum TipoNotificacion {
  CITA_CREADA = 'CITA_CREADA',
  CITA_CONFIRMADA = 'CITA_CONFIRMADA',
  CITA_CANCELADA = 'CITA_CANCELADA',
  CITA_REPROGRAMADA = 'CITA_REPROGRAMADA',
  CITA_RECORDATORIO = 'CITA_RECORDATORIO',
}

/**
 * Datos comunes de todas las notificaciones
 */
export interface NotificacionBase {
  destinatario: string; // Email del destinatario
  nombreDestinatario: string; // Nombre del cliente
}

/**
 * Datos de un servicio para las notificaciones
 */
export interface ServicioNotificacion {
  nombre: string;
  duracion: number;
  precio: number;
}

/**
 * Datos de entrada para notificación de cita creada
 */
export interface InputCitaCreada extends NotificacionBase {
  numeroConfirmacion: string;
  nombreTrabajadora: string;
  fecha: Date;
  servicios: ServicioNotificacion[];
  duracionTotal: number;
  precioTotal: number;
  tokenCancelacion: string;
}

/**
 * Datos de entrada para notificación de cita confirmada
 */
export interface InputCitaConfirmada extends NotificacionBase {
  numeroConfirmacion: string;
  nombreTrabajadora: string;
  fecha: Date;
  servicios: ServicioNotificacion[];
  duracionTotal: number;
  precioTotal: number;
  tokenCancelacion: string;
}

/**
 * Datos de entrada para notificación de cita cancelada
 */
export interface InputCitaCancelada extends NotificacionBase {
  numeroConfirmacion: string;
  nombreTrabajadora: string;
  fecha: Date;
  servicios: ServicioNotificacion[];
  motivo?: string; // Motivo de cancelación (opcional)
}

/**
 * Datos de entrada para notificación de cita reprogramada
 */
export interface InputCitaReprogramada extends NotificacionBase {
  numeroConfirmacion: string;
  nombreTrabajadora: string;
  fechaAnterior: Date;
  fecha: Date;
  tokenCancelacion: string;
}

/**
 * Datos de entrada para el recordatorio de una cita
 */
export interface InputCitaRecordatorio extends NotificacionBase {
  numeroConfirmacion: string;
  nombreTrabajadora: string;
  fecha: Date;
  servicios: string[];
}

/**
 * Resultado del envío de una notificación
 */
export interface ResultadoEnvio {
  exito: boolean;
  idMensaje?: string; // ID de Resend si fue exitoso
  error?: string; // Mensaje de error si falló
  timestamp: Date;
}

/**
 * Configuración de email
 */
export interface ConfiguracionEmail {
  remitente: string; // Email del remitente (Ej: "Manicure Spa <noreply@spa.com>")
  asunto: string;
  html: string;
}

export interface EmailProvider {
  send(params: {
    from: string;
    to: string;
    subject: string;
    html: string;
  }): Promise<{ id?: string }>;
}
