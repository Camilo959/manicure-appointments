import { Router } from 'express';
import { authenticate, optionalAuthenticate } from '../../middlewares/auth.middleware';
import { authorizeRoles } from '../../middlewares/role.middleware';
import { validate } from '../../middlewares/validate.middleware';
import {
  crearTrabajadora,
  listarTrabajadoras,
  obtenerTrabajadoraPorId,
  actualizarTrabajadora,
  cambiarEstadoTrabajadora,
  eliminarTrabajadora,
} from './trabajadora.controller';
import {
  crearTrabajadoraSchema,
  actualizarTrabajadoraSchema,
  cambiarEstadoTrabajadoraSchema,
  obtenerTrabajadoraPorIdSchema,
  eliminarTrabajadoraSchema,
} from './trabajadora.validation';

const router = Router();

/**
 * @route   POST /api/trabajadoras
 * @desc    Crear una nueva trabajadora
 * @access  Private - Solo ADMIN
 */
router.post(
  '/',
  authenticate,
  authorizeRoles('ADMIN'),
  validate(crearTrabajadoraSchema),
  crearTrabajadora
);

/**
 * @route   GET /api/trabajadoras
 * @desc    Listar trabajadoras (todas para ADMIN, solo activas para el resto).
 *          Fuera del personal solo se devuelven id y nombre.
 * @access  Public
 */
router.get(
  '/',
  optionalAuthenticate,
  listarTrabajadoras
);

/**
 * @route   GET /api/trabajadoras/:id
 * @desc    Obtener una trabajadora por ID
 * @access  Private - Solo ADMIN
 */
router.get(
  '/:id',
  authenticate,
  authorizeRoles('ADMIN'),
  validate(obtenerTrabajadoraPorIdSchema),
  obtenerTrabajadoraPorId
);

/**
 * @route   PUT /api/trabajadoras/:id
 * @desc    Actualizar una trabajadora
 * @access  Private - Solo ADMIN
 */
router.put(
  '/:id',
  authenticate,
  authorizeRoles('ADMIN'),
  validate(actualizarTrabajadoraSchema),
  actualizarTrabajadora
);

/**
 * @route   PATCH /api/trabajadoras/:id/estado
 * @desc    Activar o desactivar una trabajadora
 * @access  Private - Solo ADMIN
 */
router.patch(
  '/:id/estado',
  authenticate,
  authorizeRoles('ADMIN'),
  validate(cambiarEstadoTrabajadoraSchema),
  cambiarEstadoTrabajadora
);

/**
 * @route   DELETE /api/trabajadoras/:id
 * @desc    Eliminar (soft delete) una trabajadora; equivalente a PATCH /api/trabajadoras/:id/estado con { activa: false }. Ambos endpoints coexisten por conveniencia RESTful.
 * @access  Private - Solo ADMIN
 */
router.delete(
  '/:id',
  authenticate,
  authorizeRoles('ADMIN'),
  validate(eliminarTrabajadoraSchema),
  eliminarTrabajadora
);

export default router;