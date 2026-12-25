import { z } from 'zod';
import { fechaParaColumnaDate } from '../../utils/fecha.utils';

const DIAS_MAXIMOS = 366;
const MS_POR_DIA = 24 * 60 * 60 * 1000;

const fechaValidation = z.iso.date('Fecha inválida. Usar YYYY-MM-DD').optional();

/** Periodo en fechas del negocio, ambas incluidas. Sin fechas: el mes actual. */
export const consultarEstadisticasSchema = z
  .object({ desde: fechaValidation, hasta: fechaValidation })
  .refine(({ desde, hasta }) => Boolean(desde) === Boolean(hasta), {
    message: 'Indique ambas fechas o ninguna',
    path: ['hasta'],
  })
  .refine(({ desde, hasta }) => !desde || !hasta || desde <= hasta, {
    message: 'La fecha final no puede ser anterior a la inicial',
    path: ['hasta'],
  })
  .refine(
    ({ desde, hasta }) =>
      !desde ||
      !hasta ||
      fechaParaColumnaDate(hasta).getTime() - fechaParaColumnaDate(desde).getTime() <
        DIAS_MAXIMOS * MS_POR_DIA,
    { message: `El periodo no puede superar ${DIAS_MAXIMOS} días`, path: ['hasta'] }
  );

export type ConsultarEstadisticasInput = z.infer<typeof consultarEstadisticasSchema>;
