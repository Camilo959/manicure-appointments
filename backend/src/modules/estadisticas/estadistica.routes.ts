import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware';
import { requireAdmin } from '../../middlewares/role.middleware';
import { consultarEstadisticas } from './estadistica.controller';

const router = Router();

/**
 * @route   GET /api/estadisticas
 * @desc    Citas e ingresos de un periodo (desde, hasta). Por defecto, el mes actual
 * @access  Private - Solo ADMIN
 */
router.get('/', authenticate, requireAdmin, consultarEstadisticas);

export default router;
