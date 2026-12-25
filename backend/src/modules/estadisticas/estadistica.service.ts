import { EstadoCita } from '../../../generated/prisma/enums';
import { ESTADOS_OCUPADOS } from '../../types/disponibilidad.types';
import { combinarFechaHora, fechaEnZona, sumarDias } from '../../utils/fecha.utils';
import type { CitaRepository } from '../citas/cita.repository';
import type { EstadisticaRepository } from './estadistica.repository';
import type { ConsultarEstadisticasInput } from './estadistica.validation';

const CANTIDAD_SERVICIOS = 5;

export class EstadisticaService {
  constructor(
    private repository: EstadisticaRepository,
    private citaRepository: CitaRepository
  ) {}

  async consultar(filtros: ConsultarEstadisticasInput) {
    const { zonaHoraria } = await this.citaRepository.obtenerConfiguracionHorarios();
    const { desde, hasta } = this.resolverPeriodo(filtros, zonaHoraria);
    const periodo = {
      inicio: combinarFechaHora(desde, '00:00', zonaHoraria),
      fin: combinarFechaHora(sumarDias(hasta, 1), '00:00', zonaHoraria),
    };

    const [totales, porDia, porTrabajadora, serviciosMasPedidos] = await Promise.all([
      this.repository.totalesPorEstado(periodo),
      this.repository.porDia(periodo, zonaHoraria),
      this.repository.porTrabajadora(periodo),
      this.repository.serviciosMasPedidos(periodo, CANTIDAD_SERVICIOS),
    ]);

    const contar = (estado: EstadoCita) =>
      totales.find((total) => total.estado === estado)?._count ?? 0;
    const sumar = (estados: EstadoCita[]) =>
      totales
        .filter(({ estado }) => estados.includes(estado))
        .reduce((suma, total) => suma + (total._sum.precioTotal ?? 0), 0);

    const atendidas = contar('COMPLETADA') + contar('NO_ASISTIO');

    return {
      desde,
      hasta,
      citas: {
        total: totales.reduce((suma, total) => suma + total._count, 0),
        porEstado: Object.fromEntries(
          Object.values(EstadoCita).map((estado) => [estado, contar(estado)])
        ) as Record<EstadoCita, number>,
        /** Proporción (0 a 1) de las citas ya cerradas; null si todavía no hay ninguna */
        tasaInasistencia: atendidas ? contar('NO_ASISTIO') / atendidas : null,
      },
      ingresos: {
        reales: sumar(['COMPLETADA']),
        esperados: sumar(ESTADOS_OCUPADOS),
      },
      porDia,
      porTrabajadora,
      serviciosMasPedidos,
    };
  }

  private resolverPeriodo({ desde, hasta }: ConsultarEstadisticasInput, zona: string) {
    if (desde && hasta) return { desde, hasta };

    const primerDia = `${fechaEnZona(new Date(), zona).slice(0, 7)}-01`;
    const mesSiguiente = `${sumarDias(primerDia, 31).slice(0, 7)}-01`;
    return { desde: primerDia, hasta: sumarDias(mesSiguiente, -1) };
  }
}
