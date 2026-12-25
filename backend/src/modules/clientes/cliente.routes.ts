import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware';
import { requireCliente, requireStaff } from '../../middlewares/role.middleware';
import { limitarRegistro } from '../../middlewares/rate-limit.middleware';
import { validate } from '../../middlewares/validate.middleware';
import {
  actualizarCliente,
  listarClientes,
  obtenerCitasCliente,
  obtenerCliente,
  obtenerMiPerfilCliente,
  obtenerMisCitasCliente,
  registrarCliente,
} from './cliente.controller';
import {
  actualizarClienteSchema,
  obtenerClienteSchema,
  registrarClienteSchema,
} from './cliente.validation';

const router = Router();

/**
 * @route   POST /api/clientes/register
 * @desc    Crear cuenta opcional de cliente (login)
 * @access  Public
 */
router.post('/register', limitarRegistro, validate(registrarClienteSchema), registrarCliente);

/**
 * @route   GET /api/clientes/me
 * @desc    Obtener perfil del cliente autenticado
 * @access  Private - CLIENTE
 */
router.get('/me', authenticate, requireCliente, obtenerMiPerfilCliente);

/**
 * @route   GET /api/clientes/me/citas
 * @desc    Obtener historial de citas del cliente autenticado
 * @access  Private - CLIENTE
 */
router.get('/me/citas', authenticate, requireCliente, obtenerMisCitasCliente);

/**
 * @route   GET /api/clientes
 * @desc    Listar clientes (filtros: q, pagina, limite)
 * @access  Private - ADMIN y TRABAJADORA
 */
router.get('/', authenticate, requireStaff, listarClientes);

/**
 * @route   GET /api/clientes/:id
 * @desc    Obtener un cliente
 * @access  Private - ADMIN y TRABAJADORA
 */
router.get('/:id', authenticate, requireStaff, validate(obtenerClienteSchema), obtenerCliente);

/**
 * @route   GET /api/clientes/:id/citas
 * @desc    Historial de citas de un cliente
 * @access  Private - ADMIN y TRABAJADORA
 */
router.get(
  '/:id/citas',
  authenticate,
  requireStaff,
  validate(obtenerClienteSchema),
  obtenerCitasCliente
);

/**
 * @route   PATCH /api/clientes/:id
 * @desc    Corregir nombre, teléfono o email de contacto
 * @access  Private - ADMIN y TRABAJADORA
 */
router.patch(
  '/:id',
  authenticate,
  requireStaff,
  validate(actualizarClienteSchema),
  actualizarCliente
);

export default router;
