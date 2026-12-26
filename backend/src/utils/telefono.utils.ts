import { z } from 'zod';

const CELULAR_COLOMBIANO = /^(\+?57)?3\d{9}$/;

/**
 * Celular colombiano, con o sin indicativo. El resultado siempre es
 * `+573001234567`: el teléfono identifica al cliente y debe tener un solo formato.
 */
export const telefonoSchema = z
  .string({ message: 'El teléfono es obligatorio' })
  .trim()
  .regex(CELULAR_COLOMBIANO, 'Formato de teléfono inválido. Ej: +573001234567')
  .overwrite((telefono) => `+57${telefono.slice(-10)}`);
