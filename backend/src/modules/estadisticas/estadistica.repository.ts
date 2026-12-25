import prisma from '../../config/prisma';

export interface Periodo {
  /** Incluido */
  inicio: Date;
  /** Excluido */
  fin: Date;
}

export interface EstadisticaDia {
  fecha: string;
  citas: number;
  ingresos: number;
}

export interface EstadisticaTrabajadora {
  id: string;
  nombre: string;
  citas: number;
  ingresos: number;
}

export interface EstadisticaServicio {
  id: string;
  nombre: string;
  cantidad: number;
  ingresos: number;
}

/**
 * Los desgloses no cuentan las citas canceladas, y sus ingresos son solo los de
 * las citas completadas. Las sumas se convierten a float8 porque la de enteros
 * es bigint, que no se puede enviar como JSON (y es exacta hasta 9 mil billones).
 */
export class EstadisticaRepository {
  async totalesPorEstado({ inicio, fin }: Periodo) {
    return prisma.cita.groupBy({
      by: ['estado'],
      where: { fechaInicio: { gte: inicio, lt: fin } },
      _count: true,
      _sum: { precioTotal: true },
    });
  }

  async porDia({ inicio, fin }: Periodo, zona: string) {
    // `fechaInicio` guarda UTC sin zona: primero se interpreta como UTC y luego se
    // pasa a la zona del negocio.
    return prisma.$queryRaw<EstadisticaDia[]>`
      SELECT
        to_char("fechaInicio" AT TIME ZONE 'UTC' AT TIME ZONE ${zona}, 'YYYY-MM-DD') AS "fecha",
        count(*)::int AS "citas",
        coalesce(sum("precioTotal") FILTER (WHERE "estado" = 'COMPLETADA'), 0)::float8 AS "ingresos"
      FROM "Cita"
      WHERE "fechaInicio" >= ${inicio} AND "fechaInicio" < ${fin} AND "estado" <> 'CANCELADA'
      GROUP BY 1
      ORDER BY 1
    `;
  }

  async porTrabajadora({ inicio, fin }: Periodo) {
    return prisma.$queryRaw<EstadisticaTrabajadora[]>`
      SELECT
        t."id",
        t."nombre",
        count(*)::int AS "citas",
        coalesce(sum(c."precioTotal") FILTER (WHERE c."estado" = 'COMPLETADA'), 0)::float8 AS "ingresos"
      FROM "Cita" c
      JOIN "Trabajadora" t ON t."id" = c."trabajadoraId"
      WHERE c."fechaInicio" >= ${inicio} AND c."fechaInicio" < ${fin} AND c."estado" <> 'CANCELADA'
      GROUP BY t."id"
      ORDER BY "citas" DESC, t."nombre", t."id"
    `;
  }

  async serviciosMasPedidos({ inicio, fin }: Periodo, cantidad: number) {
    return prisma.$queryRaw<EstadisticaServicio[]>`
      SELECT
        s."id",
        s."nombre",
        count(*)::int AS "cantidad",
        coalesce(sum(cs."precioUnitario") FILTER (WHERE c."estado" = 'COMPLETADA'), 0)::float8 AS "ingresos"
      FROM "CitaServicio" cs
      JOIN "Cita" c ON c."id" = cs."citaId"
      JOIN "Servicio" s ON s."id" = cs."servicioId"
      WHERE c."fechaInicio" >= ${inicio} AND c."fechaInicio" < ${fin} AND c."estado" <> 'CANCELADA'
      GROUP BY s."id"
      ORDER BY "cantidad" DESC, s."nombre", s."id"
      LIMIT ${cantidad}
    `;
  }
}
