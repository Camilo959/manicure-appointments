import { z } from 'zod';

/** Parámetros comunes de todos los listados: `?pagina=1&limite=20` */
export const paginacionSchema = z.object({
  pagina: z.coerce.number().int().min(1).max(1_000_000).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(20),
});

export type Paginacion = z.infer<typeof paginacionSchema>;

/** Convierte la página en los parámetros que usa Prisma */
export function aSkipTake({ pagina, limite }: Paginacion) {
  return { skip: (pagina - 1) * limite, take: limite };
}
