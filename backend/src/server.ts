import { app } from './app';
import { validateConfig } from './config/env';
import { iniciarRecordatorios } from './modules/recordatorios/recordatorio.tarea';
import "dotenv/config";

validateConfig();

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
    iniciarRecordatorios();
});