import { Router } from 'express';
import swaggerUi from 'swagger-ui-express';
import { documentoOpenApi } from './openapi';

const router = Router();

/**
 * @route   GET /api/docs y /api/docs/openapi.json
 * @desc    Documentación interactiva y su documento OpenAPI
 * @access  Public - No se publica en producción
 */
router.get('/openapi.json', (_req, res) => void res.json(documentoOpenApi));
router.use('/', swaggerUi.serve, swaggerUi.setup(documentoOpenApi));

export default router;
