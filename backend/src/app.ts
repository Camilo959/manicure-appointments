import express from 'express';
import cors from 'cors';

import { config } from './config/env';
import { errorHandler } from './middlewares/error.middleware';
import { registrarPeticiones } from './middlewares/registro.middleware';

// Rutas
import authRoutes from './modules/auth/auth.routes';
import servicioRoutes from './modules/servicios/servicio.routes';
import disponibilidadRoutes from './modules/citas/disponibilidad.routes';
import trabajadoraRoutes from './modules/trabajadoras/trabajadora.routes';
import citaRoutes from './modules/citas/cita.routes';
import usuarioRoutes from './modules/usuarios/usuario.routes';
import clienteRoutes from './modules/clientes/cliente.routes';
import diaBloqueadoRoutes from './modules/dias-bloqueados/dia-bloqueado.routes';
import estadisticaRoutes from './modules/estadisticas/estadistica.routes';

export const app = express();

app.set('trust proxy', config.trustProxy);

// Middlewares globales
app.use(registrarPeticiones());
app.use(cors());
app.use(express.json());

// Health check
app.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok' })
});

// Rutas
app.use('/api/auth', authRoutes);
app.use('/api/servicios', servicioRoutes);
app.use('/api/trabajadoras', trabajadoraRoutes);
app.use('/api/usuarios', usuarioRoutes);
app.use('/api/clientes', clienteRoutes);
app.use('/api/disponibilidad', disponibilidadRoutes);
app.use('/api/citas', citaRoutes);
app.use('/api/dias-bloqueados', diaBloqueadoRoutes);
app.use('/api/estadisticas', estadisticaRoutes);


// Middleware de errores (SIEMPRE al final)
app.use(errorHandler);

export default app;