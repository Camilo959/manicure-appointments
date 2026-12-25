import { z } from 'zod';
import { EstadoCita } from '../../../generated/prisma/enums';

/**
 * Regex para validar teléfono colombiano móvil (ejemplo)
 * Formatos válidos: +573001234567 o 3001234567
 */
const TELEFONO_REGEX = /^(\+?57)?3\d{9}$/;

/**
 * Regex para formato de hora HH:mm
 */
const HORA_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Validación de teléfono
 */
const telefonoValidation = z
  .string({ message: 'El teléfono es obligatorio' })
  .regex(TELEFONO_REGEX, 'Formato de teléfono inválido. Ej: +573001234567')
  .trim();

/**
 * Validación de email opcional
 */
const emailOpcionalValidation = z
  .string()
  .email('Email inválido')
  .trim()
  .toLowerCase()
  .optional()
  .or(z.literal(''));

/**
 * Validación de fecha YYYY-MM-DD
 */
const fechaValidation = z.iso.date('Fecha inválida. Usar YYYY-MM-DD');

/**
 * Validación de hora HH:mm
 */
const horaValidation = z
  .string({ message: 'La hora es obligatoria' })
  .regex(HORA_REGEX, 'Formato de hora inválido. Usar HH:mm (00:00 - 23:59)');

/**
 * Schema para agendar cita pública
 */
export const agendarCitaPublicaSchema = z.object({
  body: z.object({
    nombreCliente: z
      .string({ message: 'El nombre del cliente es obligatorio' })
      .min(3, 'El nombre debe tener al menos 3 caracteres')
      .max(100, 'El nombre no puede superar 100 caracteres')
      .trim()
      .refine((val) => val.length > 0, 'El nombre no puede estar vacío'),

    telefono: telefonoValidation,

    email: emailOpcionalValidation,

    trabajadoraId: z
      .string({ message: 'El ID de la trabajadora es obligatorio' })
      .uuid('ID de trabajadora inválido'),

    fecha: fechaValidation,

    horaInicio: horaValidation,

    serviciosIds: z
      .array(z.string().uuid('ID de servicio inválido'), {
        message: 'Debe proporcionar al menos un servicio',
      })
      .min(1, 'Debe seleccionar al menos un servicio')
      .max(10, 'No puede seleccionar más de 10 servicios'),
  }),
});

export const confirmarCitaSchema = z.object({
  params: z.object({
    id: z.string().uuid('ID de cita inválido'),
  }),
});

export const cancelarCitaSchema = z.object({
  params: z.object({
    id: z.string().uuid('ID de cita inválido'),
  }),
  body: z.object({
    motivo: z.string().trim().min(1, 'El motivo no puede estar vacío').optional(),
  }).optional(),
});

export const cancelarCitaPorTokenSchema = z.object({
  params: z.object({
    token: z.string().uuid('Token de cancelación inválido'),
  }),
});

export const obtenerCitaSchema = confirmarCitaSchema;
export const registrarResultadoSchema = confirmarCitaSchema;

export const reprogramarCitaSchema = z.object({
  params: z.object({
    id: z.string().uuid('ID de cita inválido'),
  }),
  body: z.object({
    fecha: fechaValidation,
    horaInicio: horaValidation,
    trabajadoraId: z.string().uuid('ID de trabajadora inválido').optional(),
  }),
});

/**
 * Filtros del listado. `desde` y `hasta` son fechas del negocio, ambas incluidas.
 */
export const listarCitasSchema = z.object({
  desde: fechaValidation.optional(),
  hasta: fechaValidation.optional(),
  estado: z.enum(EstadoCita, 'Estado de cita inválido').optional(),
  trabajadoraId: z.string().uuid('ID de trabajadora inválido').optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(20),
});

/**
 * Type exports
 */
export type ListarCitasInput = z.infer<typeof listarCitasSchema>;
export type ReprogramarCitaInput = z.infer<typeof reprogramarCitaSchema>['body'];
export type AgendarCitaPublicaInput = z.infer<
  typeof agendarCitaPublicaSchema
>['body'];