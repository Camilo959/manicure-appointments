import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware';
import { requireAdmin, requireStaff } from '../../middlewares/role.middleware';
import { validate } from '../../middlewares/validate.middleware';
import {
  crearDiaBloqueado,
  eliminarDiaBloqueado,
  listarDiasBloqueados,
} from './dia-bloqueado.controller';
import { crearDiaBloqueadoSchema, eliminarDiaBloqueadoSchema } from './dia-bloqueado.validation';

const router = Router();

/**
 * @route   GET /api/dias-bloqueados
 * @access  Private - ADMIN y TRABAJADORA
 */
router.get('/', authenticate, requireStaff, listarDiasBloqueados);

/**
 * @route   POST /api/dias-bloqueados
 * @access  Private - Solo ADMIN
 */
router.post(
  '/',
  authenticate,
  requireAdmin,
  validate(crearDiaBloqueadoSchema),
  crearDiaBloqueado
);

/**
 * @route   DELETE /api/dias-bloqueados/:id
 * @access  Private - Solo ADMIN
 */
router.delete(
  '/:id',
  authenticate,
  requireAdmin,
  validate(eliminarDiaBloqueadoSchema),
  eliminarDiaBloqueado
);

export default router;
