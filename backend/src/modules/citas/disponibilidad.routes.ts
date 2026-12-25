import { Router } from 'express';
import { DisponibilidadController } from './disponibilidad.controller';

const router = Router();
const disponibilidadController = new DisponibilidadController();

/**
 * @route GET /api/disponibilidad
 * @desc Consultar horarios disponibles
 * @access Público (se necesita para agendar sin cuenta)
 */
router.get(
  '/',
  disponibilidadController.consultarDisponibilidad
);

export default router;