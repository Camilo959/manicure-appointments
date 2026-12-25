import { addMinutes, areIntervalsOverlapping } from 'date-fns';
import { PrismaClient } from '../../../generated/prisma/client';
import {
  ConsultarDisponibilidadInput,
  DisponibilidadResponse,
  SlotDisponible,
  ESTADOS_OCUPADOS,
} from '../../types/disponibilidad.types';
import {
  DuracionInvalidaError,
  FechaEnPasadoError,
  FechaFueraDeRangoError,
  ServicioNoDisponibleError,
  ServiciosNoEncontradosError,
  TrabajadoraNoDisponibleError,
} from './cita.errors';
import {
  CONFIGURACION_HORARIA_FALLBACK,
  normalizarHoraHHmm,
  type ConfiguracionHorariaAgenda,
} from './cita.types';
import { validarFechaMaxima } from './disponibilidad.validation';
import {
  combinarFechaHora,
  fechaEnZona,
  fechaParaColumnaDate,
  sumarDias,
} from '../../utils/fecha.utils';

export class DisponibilidadService {
  constructor(private prisma: PrismaClient) {}

  /**
   * Consulta horarios disponibles para una trabajadora en una fecha específica
   */
  async consultarDisponibilidad(
    input: ConsultarDisponibilidadInput
  ): Promise<DisponibilidadResponse> {
    const { fecha, trabajadoraId, serviciosIds } = input;
    const configHoraria = await this.obtenerConfiguracionHorariaActiva();

    // 1. Validar fecha no esté en el pasado
    const hoy = fechaEnZona(new Date(), configHoraria.zonaHoraria);

    if (fecha < hoy) {
      throw new FechaEnPasadoError();
    }

    if (!validarFechaMaxima(fecha, hoy, configHoraria.maxDiasAnticipacion)) {
      throw new FechaFueraDeRangoError(configHoraria.maxDiasAnticipacion);
    }

    // 2. Validar trabajadora existe y está activa
    const trabajadora = await this.prisma.trabajadora.findUnique({
      where: { id: trabajadoraId },
    });

    if (!trabajadora) {
      throw new TrabajadoraNoDisponibleError('seleccionada');
    }

    if (!trabajadora.activa) {
      throw new TrabajadoraNoDisponibleError(trabajadora.nombre);
    }

    // 3. Verificar si el día está bloqueado
    const diaBloqueado = await this.prisma.diaBloqueado.findUnique({
      where: { fecha: fechaParaColumnaDate(fecha) },
    });

    if (diaBloqueado) {
      return {
        fecha,
        trabajadoraId,
        duracionTotalMinutos: 0,
        slotsDisponibles: [],
      };
    }

    // 4. Obtener servicios y calcular duración total
    const servicios = await this.prisma.servicio.findMany({
      where: {
        id: { in: serviciosIds },
        activo: true,
      },
    });

    if (servicios.length !== serviciosIds.length) {
      const serviciosExistentes = await this.prisma.servicio.findMany({
        where: {
          id: { in: serviciosIds },
        },
        select: {
          id: true,
          nombre: true,
          activo: true,
        },
      });

      const encontrados = serviciosExistentes.map((servicio) => servicio.id);
      const faltantes = serviciosIds.filter((id) => !encontrados.includes(id));

      if (faltantes.length > 0) {
        throw new ServiciosNoEncontradosError(faltantes);
      }

      const servicioInactivo = serviciosExistentes.find((servicio) => !servicio.activo);
      if (servicioInactivo) {
        throw new ServicioNoDisponibleError(servicioInactivo.nombre);
      }

      throw new ServiciosNoEncontradosError(serviciosIds);
    }

    const duracionTotalMinutos = servicios.reduce(
      (total, servicio) => total + servicio.duracionMinutos,
      0
    );

    if (duracionTotalMinutos > configHoraria.duracionMaximaCitaMinutos) {
      throw new DuracionInvalidaError();
    }

    // 5. Obtener citas ocupadas del día
    const citasOcupadas = await this.obtenerCitasOcupadas(
      trabajadoraId,
      fecha,
      configHoraria.zonaHoraria
    );

    // 6. Generar slots disponibles
    const slotsDisponibles = this.generarSlotsDisponibles(
      fecha,
      duracionTotalMinutos,
      citasOcupadas,
      configHoraria
    );

    return {
      fecha,
      trabajadoraId,
      duracionTotalMinutos,
      slotsDisponibles,
    };
  }

  /**
   * Obtiene las citas activas que ocupan parte del día (en la zona del negocio)
   */
  private async obtenerCitasOcupadas(
    trabajadoraId: string,
    fecha: string,
    zona: string
  ): Promise<Array<{ fechaInicio: Date; fechaFin: Date }>> {
    return this.prisma.cita.findMany({
      where: {
        trabajadoraId,
        estado: { in: ESTADOS_OCUPADOS },
        fechaInicio: { lt: combinarFechaHora(sumarDias(fecha, 1), '00:00', zona) },
        fechaFin: { gt: combinarFechaHora(fecha, '00:00', zona) },
      },
      select: {
        fechaInicio: true,
        fechaFin: true,
      },
      orderBy: {
        fechaInicio: 'asc',
      },
    });
  }

  /**
   * Genera los slots libres entre la apertura y el cierre.
   * Omite los que ya empezaron y los que se solapan con una cita.
   */
  private generarSlotsDisponibles(
    fecha: string,
    duracionMinutos: number,
    citasOcupadas: Array<{ fechaInicio: Date; fechaFin: Date }>,
    config: ConfiguracionHorariaAgenda
  ): SlotDisponible[] {
    const ahora = new Date();
    const cierre = combinarFechaHora(fecha, config.horaCierre, config.zonaHoraria);
    const slots: SlotDisponible[] = [];

    let inicio = combinarFechaHora(fecha, config.horaApertura, config.zonaHoraria);
    let fin = addMinutes(inicio, duracionMinutos);

    while (fin <= cierre) {
      const slot = { start: inicio, end: fin };
      // Dos citas que solo se tocan en el borde no se solapan
      const ocupado = citasOcupadas.some((cita) =>
        areIntervalsOverlapping(slot, { start: cita.fechaInicio, end: cita.fechaFin })
      );

      if (inicio > ahora && !ocupado) {
        slots.push({ inicio, fin });
      }

      inicio = addMinutes(inicio, config.intervaloSlotsMinutos);
      fin = addMinutes(inicio, duracionMinutos);
    }

    return slots;
  }

  private async obtenerConfiguracionHorariaActiva(): Promise<ConfiguracionHorariaAgenda> {
    const nodeEnv = process.env.NODE_ENV;
    const entornoPermiteFallback = !nodeEnv || ['development', 'test'].includes(nodeEnv);

    try {
      const rows = await this.prisma.$queryRaw<Array<{
        horaApertura: unknown;
        horaCierre: unknown;
        duracionMaximaCitaMinutos: number;
        intervaloSlotsMinutos: number;
        maxDiasAnticipacion: number;
        zonaHoraria: string;
      }>>`
        SELECT
          "horaApertura",
          "horaCierre",
          "duracionMaximaCitaMinutos",
          "intervaloSlotsMinutos",
          "maxDiasAnticipacion",
          "zonaHoraria"
        FROM "ConfiguracionHoraria"
        WHERE "activa" = true
        ORDER BY "updatedAt" DESC
        LIMIT 1
      `;

      if (rows.length === 0) {
        if (entornoPermiteFallback) {
          return CONFIGURACION_HORARIA_FALLBACK;
        }

        throw new Error('No existe una configuración horaria activa en base de datos');
      }

      const row = rows[0];

      return {
        horaApertura: normalizarHoraHHmm(row.horaApertura),
        horaCierre: normalizarHoraHHmm(row.horaCierre),
        duracionMaximaCitaMinutos: row.duracionMaximaCitaMinutos,
        intervaloSlotsMinutos: row.intervaloSlotsMinutos,
        maxDiasAnticipacion: row.maxDiasAnticipacion,
        zonaHoraria: row.zonaHoraria,
      };
    } catch (error) {
      if (entornoPermiteFallback) {
        return CONFIGURACION_HORARIA_FALLBACK;
      }

      throw error;
    }
  }
}