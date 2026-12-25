import 'dotenv/config';
import { app } from './app';
import { config, validateConfig } from './config/env';
import { logger } from './config/logger';
import { iniciarRecordatorios } from './modules/recordatorios/recordatorio.tarea';

validateConfig();

app.listen(config.port, (error) => {
    if (error) {
        logger.fatal({ err: error }, 'No se pudo iniciar el servidor');
        process.exit(1);
    }

    logger.info({ puerto: config.port, entorno: config.nodeEnv }, 'Servidor iniciado');
    iniciarRecordatorios();
});
