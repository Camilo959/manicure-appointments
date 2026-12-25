import { z } from 'zod';
import { paginacionSchema } from '../../utils/paginacion.utils';

export const crearDiaBloqueadoSchema = z.object({
  body: z.object({
    fecha: z.iso.date('Fecha inválida. Usar YYYY-MM-DD'),
    motivo: z.string().trim().min(1).max(200, 'El motivo no puede superar 200 caracteres').optional(),
  }),
});

/** `desde` permite omitir los días que ya pasaron */
export const listarDiasBloqueadosSchema = paginacionSchema.extend({
  desde: z.iso.date('Fecha inválida. Usar YYYY-MM-DD').optional(),
});

export const eliminarDiaBloqueadoSchema = z.object({
  params: z.object({
    id: z.string().uuid('ID de día bloqueado inválido'),
  }),
});

export type ListarDiasBloqueadosInput = z.infer<typeof listarDiasBloqueadosSchema>;
export type CrearDiaBloqueadoInput = z.infer<typeof crearDiaBloqueadoSchema>['body'];
