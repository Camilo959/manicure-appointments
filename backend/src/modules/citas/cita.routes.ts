import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware';
import { limitarAgendamiento, limitarCancelacion } from '../../middlewares/rate-limit.middleware';
import { requireStaff } from '../../middlewares/role.middleware';
import { validate } from '../../middlewares/validate.middleware';
import {
  agendarCitaPublica,
  cancelarCita,
  cancelarCitaPorToken,
  confirmarCita,
  listarCitas,
  obtenerCita,
  registrarResultado,
  reprogramarCita,
} from './cita.controller';
import {
  agendarCitaPublicaSchema,
  cancelarCitaPorTokenSchema,
  cancelarCitaSchema,
  confirmarCitaSchema,
  obtenerCitaSchema,
  registrarResultadoSchema,
  reprogramarCitaSchema,
} from './cita.validation';

const router = Router();

/**
 * @route   POST /api/citas
 * @desc    Agendar cita pública (sin autenticación)
 * @access  Public
 */
router.post(
  '/',
  limitarAgendamiento,
  validate(agendarCitaPublicaSchema),
  agendarCitaPublica
);

/**
 * @route   GET /api/citas
 * @desc    Listar citas (filtros: desde, hasta, estado, trabajadoraId, pagina, limite)
 * @access  Private - ADMIN y TRABAJADORA
 */
router.get('/', authenticate, requireStaff, listarCitas);

/**
 * @route   GET /api/citas/:id
 * @desc    Obtener una cita
 * @access  Private - ADMIN y TRABAJADORA
 */
router.get('/:id', authenticate, requireStaff, validate(obtenerCitaSchema), obtenerCita);

/**
 * @route   PATCH /api/citas/:id/reprogramar
 * @desc    Mover una cita a otra fecha, hora o trabajadora
 * @access  Private - ADMIN y TRABAJADORA
 */
router.patch(
  '/:id/reprogramar',
  authenticate,
  requireStaff,
  validate(reprogramarCitaSchema),
  reprogramarCita
);

/**
 * @route   PATCH /api/citas/:id/completar y /api/citas/:id/no-asistio
 * @desc    Registrar el resultado de una cita que ya comenzó
 * @access  Private - ADMIN y TRABAJADORA
 */
router.patch(
  '/:id/completar',
  authenticate,
  requireStaff,
  validate(registrarResultadoSchema),
  registrarResultado('COMPLETADA')
);
router.patch(
  '/:id/no-asistio',
  authenticate,
  requireStaff,
  validate(registrarResultadoSchema),
  registrarResultado('NO_ASISTIO')
);

/**
 * @route   PATCH /api/citas/:id/confirmar
 * @desc    Confirmar una cita
 * @access  Private - ADMIN y TRABAJADORA
 */
router.patch(
  '/:id/confirmar',
  authenticate,
  requireStaff,
  validate(confirmarCitaSchema),
  confirmarCita
);

/**
 * @route   PATCH /api/citas/:id/cancelar
 * @desc    Cancelar una cita desde el salón (sin límite de anticipación)
 * @access  Private - ADMIN y TRABAJADORA
 */
router.patch(
  '/:id/cancelar',
  authenticate,
  requireStaff,
  validate(cancelarCitaSchema),
  cancelarCita
);

/**
 * @route   PATCH /api/citas/cancelar/:token
 * @desc    Cancelar con el enlace enviado al cliente (24 h de anticipación)
 * @access  Public
 */
router.patch(
  '/cancelar/:token',
  limitarCancelacion,
  validate(cancelarCitaPorTokenSchema),
  cancelarCitaPorToken
);

export default router;