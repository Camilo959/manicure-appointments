import { CitaRepository, type CitaConRelaciones } from './cita.repository';
import type { AgendarCitaPublicaInput, CitaCreadaDTO, CitaStaffDTO } from './cita.types';
import type { ListarCitasInput, ReprogramarCitaInput } from './cita.validation';
import type { ConfiguracionHorariaAgenda } from './cita.types';
import {
  TrabajadoraNoDisponibleError,
  ServicioNoDisponibleError,
  FechaEnPasadoError,
  FechaFueraDeRangoError,
  HorarioNoDisponibleError,
  DiaBloqueadoError,
  SolapamientoCitaError,
  ServiciosNoEncontradosError,
  DuracionInvalidaError,
  CitaNoEncontradaError,
  CitaEstadoInvalidoError,
} from './cita.errors';
import {
  esFechaFutura,
  calcularDuracionTotal,
  calcularPrecioTotal,
  calcularFechaFin,
  generarNumeroConfirmacion,
  formatearFecha,
} from './cita.utils';
import { EstadoCita, type Prisma } from '../../../generated/prisma/client';
import { ESTADOS_OCUPADOS } from '../../types/disponibilidad.types';
import {
  notificacionesService,
  type InputCitaCancelada,
  type InputCitaConfirmada,
  type InputCitaCreada,
  type InputCitaReprogramada,
} from '../notificaciones';
import { validarFechaMaxima } from './disponibilidad.validation';
import {
  combinarFechaHora,
  fechaEnZona,
  horaAMinutos,
  sumarDias,
  ZONA_HORARIA_POR_DEFECTO,
} from '../../utils/fecha.utils';

export class CitaService {
  constructor(private repository: CitaRepository) {}

  /**
   * ⭐ FLUJO PRINCIPAL: Agendar cita pública
   * 
   * Este método maneja TODO dentro de una transacción serializable
   * para garantizar consistencia y evitar race conditions
   */
  async agendarCitaPublica(data: AgendarCitaPublicaInput): Promise<CitaCreadaDTO> {
    // Transacción con nivel de aislamiento SERIALIZABLE
    // Esto previene anomalías de lectura fantasma y write skew
    const { cita, zonaHoraria } = await this.repository.ejecutarEnTransaccion(
      async (tx) => {
        // ═══════════════════════════════════════════════════════
        // PASO 1: Validar trabajadora
        // ═══════════════════════════════════════════════════════
        const trabajadora = await this.repository.buscarTrabajadoraActiva(
          data.trabajadoraId,
          tx
        );

        if (!trabajadora) {
          throw new TrabajadoraNoDisponibleError('La trabajadora seleccionada');
        }

        // ═══════════════════════════════════════════════════════
        // PASO 2: Validar servicios
        // ═══════════════════════════════════════════════════════
        const servicios = await this.repository.buscarServiciosActivos(
          data.serviciosIds,
          tx
        );

        // Verificar que todos los servicios existan
        if (servicios.length !== data.serviciosIds.length) {
          const encontrados = servicios.map((s) => s.id);
          const faltantes = data.serviciosIds.filter((id: string) => !encontrados.includes(id));
          throw new ServiciosNoEncontradosError(faltantes);
        }

        // Verificar que todos estén activos
        const servicioInactivo = servicios.find((s) => !s.activo);
        if (servicioInactivo) {
          throw new ServicioNoDisponibleError(servicioInactivo.nombre);
        }

        // ═══════════════════════════════════════════════════════
        // PASO 3: Calcular fechas y duraciones
        // ═══════════════════════════════════════════════════════
        const config = await this.repository.obtenerConfiguracionHorarios(tx);
        const duracionTotal = calcularDuracionTotal(servicios);
        const precioTotal = calcularPrecioTotal(servicios);

        // ═══════════════════════════════════════════════════════
        // PASOS 4 y 5: Validar fecha, horario y solapamiento
        // ═══════════════════════════════════════════════════════
        const { fechaInicio, fechaFin } = await this.validarEspacioEnAgenda(
          { ...data, duracionTotal },
          config,
          tx
        );

        // ═══════════════════════════════════════════════════════
        // PASO 6: Crear o actualizar cliente
        // ═══════════════════════════════════════════════════════
        const cliente = await this.repository.buscarOCrearCliente(
          {
            nombre: data.nombreCliente,
            telefono: data.telefono,
            email: data.email,
          },
          tx
        );

        // ═══════════════════════════════════════════════════════
        // PASO 7: Generar número de confirmación
        // ═══════════════════════════════════════════════════════
        const numeroConfirmacion = generarNumeroConfirmacion(config.zonaHoraria);

        // ═══════════════════════════════════════════════════════
        // PASO 8: Crear cita y relaciones
        // ═══════════════════════════════════════════════════════
        const citaCreada = await this.repository.crearCitaConServicios(
          {
            clienteId: cliente.id,
            trabajadoraId: data.trabajadoraId,
            fechaInicio,
            fechaFin,
            duracionTotal,
            precioTotal,
            numeroConfirmacion,
            serviciosIds: data.serviciosIds,
          },
          tx
        );

        // ═══════════════════════════════════════════════════════
        // PASO 9: Devolver la cita con la zona del negocio
        // ═══════════════════════════════════════════════════════
        return { cita: citaCreada!, zonaHoraria: config.zonaHoraria };
      },
      {
        isolationLevel: 'Serializable', // 🔒 Máximo nivel de aislamiento
        timeout: 10000, // 10 segundos timeout
      }
    );

    // ═══════════════════════════════════════════════════════
    // PASO 10: Enviar notificación por email
    // ═══════════════════════════════════════════════════════
    // IMPORTANTE: Esto se ejecuta FUERA de la transacción
    // para no bloquearla. Si falla el email, la cita ya está creada.
    // Se envía al email guardado del cliente, no al que escribió el visitante.
    const citaCreada = this.formatearRespuestaCita(cita, zonaHoraria);
    this.enviarNotificacionCitaCreada(citaCreada).catch((error) => {
      // Log del error pero no propagar
      console.error('Error al enviar notificación de cita creada:', error);
    });

    // El teléfono puede pertenecer a otra persona: se devuelve lo que envió el
    // visitante, nunca los datos guardados del cliente.
    return {
      ...citaCreada,
      cliente: {
        nombre: data.nombreCliente,
        telefono: data.telefono,
        email: data.email || undefined,
      },
    };
  }

  async confirmarCita(citaId: string): Promise<CitaCreadaDTO> {
    const citaConfirmada = await this.repository.ejecutarEnTransaccion(async (tx) => {
      const cita = await this.repository.buscarCitaPorIdConRelaciones(citaId, tx);

      if (!cita) {
        throw new CitaNoEncontradaError();
      }

      const estadosConfirmables: EstadoCita[] = [
        EstadoCita.PENDIENTE,
        EstadoCita.REPROGRAMADA,
      ];

      if (!estadosConfirmables.includes(cita.estado)) {
        throw new CitaEstadoInvalidoError(cita.estado, 'confirmar');
      }

      return this.repository.actualizarEstadoCita(cita.id, EstadoCita.CONFIRMADA, tx);
    });

    this.enviarNotificacionCitaConfirmada(citaConfirmada).catch((error) => {
      console.error('Error al enviar notificación de cita confirmada:', error);
    });

    return this.formatearRespuestaCita(citaConfirmada);
  }

  async cancelarCita(citaId: string, motivo?: string): Promise<void> {
    const citaCancelada = await this.repository.ejecutarEnTransaccion(async (tx) => {
      const cita = await this.repository.buscarCitaPorIdConRelaciones(citaId, tx);

      if (!cita) {
        throw new CitaNoEncontradaError();
      }

      const estadosCancelables: EstadoCita[] = [
        EstadoCita.PENDIENTE,
        EstadoCita.CONFIRMADA,
        EstadoCita.REPROGRAMADA,
      ];

      if (!estadosCancelables.includes(cita.estado)) {
        throw new CitaEstadoInvalidoError(cita.estado, 'cancelar');
      }

      return this.repository.actualizarEstadoCita(cita.id, EstadoCita.CANCELADA, tx);
    });

    this.enviarNotificacionCitaCancelada(citaCancelada, motivo).catch((error) => {
      console.error('Error al enviar notificación de cita cancelada:', error);
    });
  }

  async cancelarCitaPorToken(tokenCancelacion: string): Promise<void> {
    const citaCancelada = await this.repository.ejecutarEnTransaccion(async (tx) => {
      const cita = await this.repository.buscarCitaPorToken(tokenCancelacion, tx);

      if (!cita) {
        throw new CitaNoEncontradaError();
      }

      const estadosCancelables: EstadoCita[] = [
        EstadoCita.PENDIENTE,
        EstadoCita.CONFIRMADA,
        EstadoCita.REPROGRAMADA,
      ];

      if (!estadosCancelables.includes(cita.estado)) {
        throw new CitaEstadoInvalidoError(cita.estado, 'cancelar');
      }

      const ahora = new Date();
      if (cita.fechaInicio < ahora) {
        throw new CitaEstadoInvalidoError(
          cita.estado,
          'cancelar',
          'No se puede cancelar una cita pasada'
        );
      }

      const horasAntes = (cita.fechaInicio.getTime() - ahora.getTime()) / (1000 * 60 * 60);
      if (horasAntes < 24) {
        throw new CitaEstadoInvalidoError(
          cita.estado,
          'cancelar',
          'La cita debe cancelarse con al menos 24 horas de anticipación'
        );
      }

      return this.repository.actualizarEstadoCita(cita.id, EstadoCita.CANCELADA, tx);
    });

    this.enviarNotificacionCitaCancelada(
      citaCancelada,
      'Cancelación solicitada por el cliente'
    ).catch((error) => {
      console.error('Error al enviar notificación de cancelación:', error);
    });
  }

  /**
   * Listar citas para el personal, con filtros y paginación
   */
  async listarCitas(filtros: ListarCitasInput) {
    const { desde, hasta, estado, trabajadoraId, pagina, limite } = filtros;
    const { zonaHoraria } = await this.repository.obtenerConfiguracionHorarios();

    const { citas, total } = await this.repository.listarCitas(
      {
        estado,
        trabajadoraId,
        fechaInicio: {
          gte: desde && combinarFechaHora(desde, '00:00', zonaHoraria),
          lt: hasta && combinarFechaHora(sumarDias(hasta, 1), '00:00', zonaHoraria),
        },
      },
      pagina,
      limite
    );

    return { citas: citas.map((cita) => this.formatearCitaStaff(cita)), total, pagina, limite };
  }

  async obtenerCita(citaId: string): Promise<CitaStaffDTO> {
    const cita = await this.repository.buscarCitaPorIdConRelaciones(citaId);

    if (!cita) {
      throw new CitaNoEncontradaError();
    }

    return this.formatearCitaStaff(cita);
  }

  /**
   * Registrar si el cliente asistió. Solo aplica cuando la cita ya comenzó.
   */
  async registrarResultado(
    citaId: string,
    resultado: 'COMPLETADA' | 'NO_ASISTIO'
  ): Promise<CitaStaffDTO> {
    const cita = await this.repository.ejecutarEnTransaccion(async (tx) => {
      const actual = await this.repository.buscarCitaPorIdConRelaciones(citaId, tx);

      if (!actual) {
        throw new CitaNoEncontradaError();
      }

      if (!ESTADOS_OCUPADOS.includes(actual.estado)) {
        throw new CitaEstadoInvalidoError(actual.estado, 'cerrar');
      }

      if (esFechaFutura(actual.fechaInicio)) {
        throw new CitaEstadoInvalidoError(
          actual.estado,
          'cerrar',
          'La cita todavía no ha comenzado'
        );
      }

      return this.repository.actualizarEstadoCita(citaId, resultado, tx);
    });

    return this.formatearCitaStaff(cita);
  }

  /**
   * Mover una cita activa a otra fecha, hora o trabajadora.
   * Conserva la duración y el precio acordados al agendar.
   */
  async reprogramarCita(citaId: string, data: ReprogramarCitaInput): Promise<CitaStaffDTO> {
    const { cita, fechaAnterior } = await this.repository.ejecutarEnTransaccion(
      async (tx) => {
        const actual = await this.repository.buscarCitaPorIdConRelaciones(citaId, tx);

        if (!actual) {
          throw new CitaNoEncontradaError();
        }

        if (!ESTADOS_OCUPADOS.includes(actual.estado)) {
          throw new CitaEstadoInvalidoError(actual.estado, 'reprogramar');
        }

        const trabajadoraId = data.trabajadoraId ?? actual.trabajadoraId;

        if (!(await this.repository.buscarTrabajadoraActiva(trabajadoraId, tx))) {
          throw new TrabajadoraNoDisponibleError('seleccionada');
        }

        const config = await this.repository.obtenerConfiguracionHorarios(tx);
        const horario = await this.validarEspacioEnAgenda(
          { ...data, trabajadoraId, duracionTotal: actual.duracionTotal, citaId },
          config,
          tx
        );

        return {
          cita: await this.repository.reprogramarCita(citaId, { ...horario, trabajadoraId }, tx),
          fechaAnterior: actual.fechaInicio,
        };
      },
      { isolationLevel: 'Serializable', timeout: 10000 }
    );

    this.enviarNotificacionCitaReprogramada(cita, fechaAnterior).catch((error) => {
      console.error('Error al enviar notificación de cita reprogramada:', error);
    });

    return this.formatearCitaStaff(cita);
  }

  /**
   * Comprueba que un horario se pueda reservar y devuelve sus instantes.
   *
   * Debe ejecutarse en una transacción Serializable. `citaId` es la cita que se
   * está moviendo, para que no choque consigo misma.
   */
  private async validarEspacioEnAgenda(
    datos: {
      fecha: string;
      horaInicio: string;
      trabajadoraId: string;
      duracionTotal: number;
      citaId?: string;
    },
    config: ConfiguracionHorariaAgenda,
    tx: Prisma.TransactionClient
  ): Promise<{ fechaInicio: Date; fechaFin: Date }> {
    const { fecha, horaInicio, trabajadoraId, duracionTotal, citaId } = datos;
    const fechaInicio = combinarFechaHora(fecha, horaInicio, config.zonaHoraria);
    const fechaFin = calcularFechaFin(fechaInicio, duracionTotal);

    if (!esFechaFutura(fechaInicio)) {
      throw new FechaEnPasadoError();
    }

    const hoy = fechaEnZona(new Date(), config.zonaHoraria);
    if (!validarFechaMaxima(fecha, hoy, config.maxDiasAnticipacion)) {
      throw new FechaFueraDeRangoError(config.maxDiasAnticipacion);
    }

    if (await this.repository.verificarDiaBloqueado(fecha, tx)) {
      throw new DiaBloqueadoError(fecha);
    }

    this.validarHorarioLaboral(horaInicio, duracionTotal, config);

    if (duracionTotal > config.duracionMaximaCitaMinutos) {
      throw new DuracionInvalidaError();
    }

    // CRÍTICO: bloquea las filas con FOR UPDATE para que otra transacción
    // concurrente no pueda crear una cita solapada.
    const solapadas = await this.repository.buscarCitasSolapadas(
      trabajadoraId,
      fechaInicio,
      fechaFin,
      tx
    );

    if (solapadas.some((cita) => cita.id !== citaId)) {
      throw new SolapamientoCitaError();
    }

    return { fechaInicio, fechaFin };
  }

  /**
   * Valida que la cita esté dentro del horario laboral
   */
  private validarHorarioLaboral(
    horaInicio: string,
    duracionMinutos: number,
    config: ConfiguracionHorariaAgenda
  ): void {
    // Se compara en minutos acumulados: una cita que cruza la medianoche debe
    // superar la hora de cierre en vez de volver a empezar en 00:00.
    const inicio = horaAMinutos(horaInicio);
    const fin = inicio + duracionMinutos;

    if (inicio < horaAMinutos(config.horaApertura) || fin > horaAMinutos(config.horaCierre)) {
      throw new HorarioNoDisponibleError(
        `El horario laboral es de ${config.horaApertura} a ${config.horaCierre}`
      );
    }
  }

  /**
   * Formatea la respuesta de la cita creada
   */
  private formatearRespuestaCita(
    cita: CitaConRelaciones,
    zonaHoraria: string = ZONA_HORARIA_POR_DEFECTO
  ): CitaCreadaDTO {
    return {
      id: cita.id,
      numeroConfirmacion: cita.numeroConfirmacion,
      cliente: {
        nombre: cita.cliente.nombre,
        telefono: cita.cliente.telefono,
        email: cita.cliente.email || undefined,
      },
      trabajadora: {
        id: cita.trabajadora.id,
        nombre: cita.trabajadora.nombre,
      },
      servicios: cita.citaServicios.map((cs) => ({
        id: cs.servicio.id,
        nombre: cs.servicio.nombre,
        duracion: cs.servicio.duracionMinutos,
        precio: Number(cs.servicio.precio),
      })),
      fechaInicio: cita.fechaInicio,
      fechaFin: cita.fechaFin,
      duracionTotal: cita.duracionTotal,
      precioTotal: Number(cita.precioTotal),
      estado: cita.estado,
      tokenCancelacion: cita.tokenCancelacion,
      instrucciones: this.generarInstrucciones(cita, zonaHoraria),
    };
  }

  private formatearCitaStaff(cita: CitaConRelaciones): CitaStaffDTO {
    const { tokenCancelacion, instrucciones, ...datos } = this.formatearRespuestaCita(cita);
    return datos;
  }

  /**
   * Genera instrucciones para el cliente
   */
  private generarInstrucciones(cita: CitaConRelaciones, zonaHoraria: string): string {
    const fecha = formatearFecha(cita.fechaInicio, zonaHoraria);
    
    return `
      ✅ Tu cita ha sido agendada exitosamente.
      
      📋 Número de confirmación: ${cita.numeroConfirmacion}
      📅 Fecha: ${fecha}
      👤 Trabajadora: ${cita.trabajadora.nombre}
      ⏱️  Duración: ${cita.duracionTotal} minutos
      💰 Total: $${cita.precioTotal}
      
      ⚠️ Para cancelar, usa tu token de cancelación.
      ⚠️ Cancela con al menos 24 horas de anticipación.
    `.trim();
  }

  /**
   * ═══════════════════════════════════════════════════════
   * ENVÍO DE NOTIFICACIÓN: CITA CREADA
   * ═══════════════════════════════════════════════════════
   * 
   * Envía email de confirmación al cliente cuando se crea una cita.
   * Este método es asíncrono pero no bloquea el flujo principal.
   */
  private async enviarNotificacionCitaCreada(cita: CitaCreadaDTO): Promise<void> {
    // Si el cliente no tiene email, no podemos notificar
    if (!cita.cliente.email) {
      console.log(`ℹ️  Cliente ${cita.cliente.nombre} no tiene email. Notificación omitida.`);
      return;
    }

    // Preparar datos para la notificación
    const datosNotificacion: InputCitaCreada = {
      destinatario: cita.cliente.email,
      nombreDestinatario: cita.cliente.nombre,
      numeroConfirmacion: cita.numeroConfirmacion,
      nombreTrabajadora: cita.trabajadora.nombre,
      fecha: cita.fechaInicio,
      servicios: cita.servicios.map(s => ({
        nombre: s.nombre,
        duracion: s.duracion,
        precio: s.precio,
      })),
      duracionTotal: cita.duracionTotal,
      precioTotal: cita.precioTotal,
      tokenCancelacion: cita.tokenCancelacion,
    };

    // Enviar notificación (async sin await para no bloquear)
    const resultado = await notificacionesService.enviarCitaCreada(datosNotificacion);

    if (resultado.exito) {
      console.log(`✅ Notificación de cita creada enviada a ${cita.cliente.email}`);
    } else {
      console.error(`❌ Error al enviar notificación: ${resultado.error}`);
    }
  }

  private async enviarNotificacionCitaConfirmada(cita: CitaConRelaciones): Promise<void> {
    if (!cita.cliente.email) {
      console.log(`ℹ️  Cliente ${cita.cliente.nombre} no tiene email. Notificación omitida.`);
      return;
    }

    const datosNotificacion: InputCitaConfirmada = {
      destinatario: cita.cliente.email,
      nombreDestinatario: cita.cliente.nombre,
      numeroConfirmacion: cita.numeroConfirmacion,
      nombreTrabajadora: cita.trabajadora.nombre,
      fecha: cita.fechaInicio,
      servicios: cita.citaServicios.map((cs) => ({
        nombre: cs.servicio.nombre,
        duracion: cs.servicio.duracionMinutos,
        precio: Number(cs.servicio.precio),
      })),
      duracionTotal: cita.duracionTotal,
      precioTotal: Number(cita.precioTotal),
      tokenCancelacion: cita.tokenCancelacion,
    };

    const resultado = await notificacionesService.enviarCitaConfirmada(datosNotificacion);

    if (resultado.exito) {
      console.log(`✅ Notificación de cita confirmada enviada a ${cita.cliente.email}`);
    } else {
      console.error(`❌ Error al enviar notificación: ${resultado.error}`);
    }
  }

  private async enviarNotificacionCitaReprogramada(
    cita: CitaConRelaciones,
    fechaAnterior: Date
  ): Promise<void> {
    if (!cita.cliente.email) return;

    const datosNotificacion: InputCitaReprogramada = {
      destinatario: cita.cliente.email,
      nombreDestinatario: cita.cliente.nombre,
      numeroConfirmacion: cita.numeroConfirmacion,
      nombreTrabajadora: cita.trabajadora.nombre,
      fechaAnterior,
      fecha: cita.fechaInicio,
      tokenCancelacion: cita.tokenCancelacion,
    };

    const resultado = await notificacionesService.enviarCitaReprogramada(datosNotificacion);

    if (!resultado.exito) {
      console.error(`❌ Error al enviar notificación: ${resultado.error}`);
    }
  }

  private async enviarNotificacionCitaCancelada(
    cita: CitaConRelaciones,
    motivo?: string
  ): Promise<void> {
    if (!cita.cliente.email) {
      console.log(`ℹ️  Cliente ${cita.cliente.nombre} no tiene email. Notificación omitida.`);
      return;
    }

    const datosNotificacion: InputCitaCancelada = {
      destinatario: cita.cliente.email,
      nombreDestinatario: cita.cliente.nombre,
      numeroConfirmacion: cita.numeroConfirmacion,
      nombreTrabajadora: cita.trabajadora.nombre,
      fecha: cita.fechaInicio,
      servicios: cita.citaServicios.map((cs) => ({
        nombre: cs.servicio.nombre,
        duracion: cs.servicio.duracionMinutos,
        precio: Number(cs.servicio.precio),
      })),
      motivo,
    };

    const resultado = await notificacionesService.enviarCitaCancelada(datosNotificacion);

    if (resultado.exito) {
      console.log(`✅ Notificación de cita cancelada enviada a ${cita.cliente.email}`);
    } else {
      console.error(`❌ Error al enviar notificación: ${resultado.error}`);
    }
  }
}