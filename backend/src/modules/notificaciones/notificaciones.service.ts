/**
 * ================================================
 * SERVICIO DE NOTIFICACIONES
 * ================================================
 * 
 * Servicio centralizado para el envío de notificaciones
 * por email usando Resend.
 * 
 * RESPONSABILIDADES:
 * - Enviar emails de forma asíncrona
 * - Manejar errores sin romper el flujo principal
 * - Logging de envíos exitosos y fallidos
 * - Validación de datos antes de enviar
 * 
 * IMPORTANTE:
 * - Los errores NO deben propagarse al flujo principal
 * - Siempre debe devolver un ResultadoEnvio
 * - Logging obligatorio para auditoría
 */

import config from '../../config/env';
import { logger } from '../../config/logger';
import { TipoNotificacion } from './notificaciones.types';
import type {
  NotificacionBase,
  InputCitaCreada,
  InputCitaConfirmada,
  InputCitaCancelada,
  InputCitaReprogramada,
  InputCitaRecordatorio,
  ResultadoEnvio,
  ConfiguracionEmail,
  EmailProvider,
} from './notificaciones.types';
import { ResendEmailProvider } from './resend.provider';
import { generarEmailCitaCreada } from './templates/cita-creada.template';
import { generarEmailCitaConfirmada } from './templates/cita-confirmada.template';
import { generarEmailCitaRecordatorio } from './templates/cita-recordatorio.template';
import { generarEmailCitaReprogramada } from './templates/cita-reprogramada.template';
import { generarEmailCitaCancelada } from './templates/cita-cancelada.template';
import {
  formatearFechaCompleta,
  extraerHora,
  generarLinkCancelacion,
} from './notificaciones.utils';

type CitaCreadaEnriquecida = InputCitaCreada & {
  fechaFormateada: string;
  hora: string;
  linkCancelacion: string;
};

type CitaConfirmadaEnriquecida = InputCitaConfirmada & {
  fechaFormateada: string;
  hora: string;
  linkCancelacion: string;
};

type CitaCanceladaEnriquecida = InputCitaCancelada & {
  fechaFormateada: string;
  hora: string;
};

/**
 * Servicio de Notificaciones
 * 
 * Patrón Singleton para reutilizar la instancia de Resend
 */
export class NotificacionesService {
  private emailProvider: EmailProvider | null = null;
  private habilitado: boolean = false;
  // El dominio de prueba de Resend solo entrega correos al dueño de la cuenta
  private readonly remitentePorDefecto: string =
    config.resend.fromEmail || 'Manicure Spa <onboarding@resend.dev>';

  constructor(emailProvider?: EmailProvider) {
    this.inicializar(emailProvider);
  }

  /**
   * Inicializa el cliente de Resend
   * Si no hay API key, el servicio queda deshabilitado pero no falla
   */
  private inicializar(emailProvider?: EmailProvider): void {
    if (emailProvider) {
      this.emailProvider = emailProvider;
      this.habilitado = true;
      return;
    }

    const apiKey = config.resend.apiKey;

    if (!apiKey || apiKey.trim() === '') {
      logger.warn('RESEND_API_KEY no configurada: no se enviarán emails');
      this.habilitado = false;
      return;
    }

    try {
      this.emailProvider = new ResendEmailProvider(apiKey);
      this.habilitado = true;
    } catch (error) {
      logger.error({ err: error }, 'No se pudo inicializar el servicio de email');
      this.habilitado = false;
    }
  }

  /**
   * ═══════════════════════════════════════════════════════
   * ENVÍO DE NOTIFICACIÓN: CITA CREADA
   * ═══════════════════════════════════════════════════════
   */
  async enviarCitaCreada(datos: InputCitaCreada): Promise<ResultadoEnvio> {
    return await this.procesarNotificacion<InputCitaCreada, CitaCreadaEnriquecida>(
      datos,
      (input) => ({
        ...input,
        fechaFormateada: formatearFechaCompleta(input.fecha),
        hora: extraerHora(input.fecha),
        linkCancelacion: generarLinkCancelacion(input.tokenCancelacion),
      }),
      (datosEnriquecidos) => {
        const emailConfig: ConfiguracionEmail = {
          remitente: this.remitentePorDefecto,
          asunto: `✅ Cita Agendada - Confirmación ${datosEnriquecidos.numeroConfirmacion}`,
          html: generarEmailCitaCreada(datosEnriquecidos),
        };
        return emailConfig;
      },
      TipoNotificacion.CITA_CREADA
    );
  }

  /**
   * ═══════════════════════════════════════════════════════
   * ENVÍO DE NOTIFICACIÓN: CITA CONFIRMADA
   * ═══════════════════════════════════════════════════════
   */
  async enviarCitaConfirmada(datos: InputCitaConfirmada): Promise<ResultadoEnvio> {
    return await this.procesarNotificacion<InputCitaConfirmada, CitaConfirmadaEnriquecida>(
      datos,
      (input) => ({
        ...input,
        fechaFormateada: formatearFechaCompleta(input.fecha),
        hora: extraerHora(input.fecha),
        linkCancelacion: generarLinkCancelacion(input.tokenCancelacion),
      }),
      (datosEnriquecidos) => {
        const emailConfig: ConfiguracionEmail = {
          remitente: this.remitentePorDefecto,
          asunto: `✔️ Cita Confirmada - ${datosEnriquecidos.numeroConfirmacion}`,
          html: generarEmailCitaConfirmada(datosEnriquecidos),
        };
        return emailConfig;
      },
      TipoNotificacion.CITA_CONFIRMADA
    );
  }

  /**
   * ═══════════════════════════════════════════════════════
   * ENVÍO DE NOTIFICACIÓN: CITA CANCELADA
   * ═══════════════════════════════════════════════════════
   */
  async enviarCitaCancelada(datos: InputCitaCancelada): Promise<ResultadoEnvio> {
    return await this.procesarNotificacion<InputCitaCancelada, CitaCanceladaEnriquecida>(
      datos,
      (input) => ({
        ...input,
        fechaFormateada: formatearFechaCompleta(input.fecha),
        hora: extraerHora(input.fecha),
      }),
      (datosEnriquecidos) => {
        const emailConfig: ConfiguracionEmail = {
          remitente: this.remitentePorDefecto,
          asunto: `❌ Cita Cancelada - ${datosEnriquecidos.numeroConfirmacion}`,
          html: generarEmailCitaCancelada(datosEnriquecidos),
        };
        return emailConfig;
      },
      TipoNotificacion.CITA_CANCELADA
    );
  }

  async enviarCitaReprogramada(datos: InputCitaReprogramada): Promise<ResultadoEnvio> {
    return await this.procesarNotificacion(
      datos,
      (input) => input,
      (input) => ({
        remitente: this.remitentePorDefecto,
        asunto: `📅 Cita Reprogramada - ${input.numeroConfirmacion}`,
        html: generarEmailCitaReprogramada(input),
      }),
      TipoNotificacion.CITA_REPROGRAMADA
    );
  }

  async enviarCitaRecordatorio(datos: InputCitaRecordatorio): Promise<ResultadoEnvio> {
    return await this.procesarNotificacion(
      datos,
      (input) => input,
      (input) => ({
        remitente: this.remitentePorDefecto,
        asunto: `⏰ Recordatorio de tu cita - ${input.numeroConfirmacion}`,
        html: generarEmailCitaRecordatorio(input),
      }),
      TipoNotificacion.CITA_RECORDATORIO
    );
  }

  private async procesarNotificacion<TInput extends NotificacionBase, TEnriquecido>(
    datos: TInput,
    enriquecerDatos: (input: TInput) => TEnriquecido,
    construirEmailConfig: (datosEnriquecidos: TEnriquecido) => ConfiguracionEmail,
    tipo: TipoNotificacion
  ): Promise<ResultadoEnvio> {
    if (!datos.destinatario || !this.esEmailValido(datos.destinatario)) {
      return this.crearResultadoFallido('Email del destinatario no válido');
    }

    const datosEnriquecidos = enriquecerDatos(datos);
    const emailConfig = construirEmailConfig(datosEnriquecidos);
    return await this.enviarEmail(datos, emailConfig, tipo);
  }

  /**
   * ═══════════════════════════════════════════════════════
   * MÉTODO INTERNO: ENVIAR EMAIL
   * ═══════════════════════════════════════════════════════
   * 
   * Maneja el envío real a través de Resend.
   * Este método NUNCA debe lanzar errores al exterior.
   */
  private async enviarEmail(
    { destinatario, numeroConfirmacion }: NotificacionBase,
    emailConfig: ConfiguracionEmail,
    tipo: TipoNotificacion
  ): Promise<ResultadoEnvio> {
    // Si el servicio está deshabilitado, solo logear
    if (!this.habilitado || !this.emailProvider) {
      logger.debug({ tipo, numeroConfirmacion }, 'Email omitido: servicio deshabilitado');
      return {
        exito: false,
        error: 'Servicio de notificaciones deshabilitado',
        timestamp: new Date(),
      };
    }

    try {
      // Enviar email usando Resend
      const resultado = await this.emailProvider.send({
        from: emailConfig.remitente,
        to: destinatario,
        subject: emailConfig.asunto,
        html: emailConfig.html,
      });

      // Log exitoso
      logger.info({ tipo, numeroConfirmacion, idMensaje: resultado.id }, 'Email enviado');

      return {
        exito: true,
        idMensaje: resultado.id,
        timestamp: new Date(),
      };

    } catch (error: any) {
      // Log de error (pero NO propagar el error)
      // El proveedor puede citar direcciones en su mensaje
      const motivo = String(error.message).replace(/\S+@\S+/g, '[email]');
      logger.error({ tipo, numeroConfirmacion, motivo }, 'No se pudo enviar el email');

      return {
        exito: false,
        error: error.message || 'Error desconocido al enviar email',
        timestamp: new Date(),
      };
    }
  }

  /**
   * ═══════════════════════════════════════════════════════
   * UTILIDADES PRIVADAS
   * ═══════════════════════════════════════════════════════
   */

  /**
   * Valida formato de email (regex básico)
   */
  private esEmailValido(email: string): boolean {
    const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return regex.test(email);
  }

  /**
   * Crea un resultado fallido estándar
   */
  private crearResultadoFallido(error: string): ResultadoEnvio {
    logger.warn(error);
    return {
      exito: false,
      error,
      timestamp: new Date(),
    };
  }

  /**
   * Verifica si el servicio está habilitado
   */
  public estaHabilitado(): boolean {
    return this.habilitado;
  }
}

/**
 * ═══════════════════════════════════════════════════════
 * INSTANCIA SINGLETON
 * ═══════════════════════════════════════════════════════
 * 
 * Exportamos una única instancia para reutilizar la
 * conexión de Resend en toda la aplicación
 */
export const notificacionesService = new NotificacionesService();
