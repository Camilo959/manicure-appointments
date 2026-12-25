import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware';
import { requireStaff } from '../../middlewares/role.middleware';
import { validate } from '../../middlewares/validate.middleware';
import {
  agendarCitaPublica,
  cancelarCita,
  cancelarCitaPorToken,
  confirmarCita,
} from './cita.controller';
import {
  agendarCitaPublicaSchema,
  cancelarCitaPorTokenSchema,
  cancelarCitaSchema,
  confirmarCitaSchema,
} from './cita.validation';

const router = Router();

/**
 * @route   POST /api/citas
 * @desc    Agendar cita pública (sin autenticación)
 * @access  Public
 */
router.post(
  '/',
  validate(agendarCitaPublicaSchema),
  agendarCitaPublica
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
  validate(cancelarCitaPorTokenSchema),
  cancelarCitaPorToken
);

export default router;