import express, { Request, Response } from 'express';
import cors from 'cors';
import cron from 'node-cron';
import helmet from 'helmet';
import dotenv from 'dotenv';

// 1. Importamos los SERVICIOS correctos (no los antiguos)
import { EventGeneratorService } from './services/eventGenerator';
import { DividendUpdaterService } from './services/dividendUpdater';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3003;

// 3. Validamos las variables de entorno NUEVAS
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
if (!GEMINI_API_KEY) {
  throw new Error("Falta la variable de entorno GEMINI_API_KEY.");
}
if (!process.env.AMQP_URL) {
  console.warn("ADVERTENCIA: Falta AMQP_URL. Usando valor por defecto (puede fallar en Docker).");
}
if (!process.env.REDIS_HOST) {
  console.warn("ADVERTENCIA: Falta REDIS_HOST. Usando valor por defecto (puede fallar en Docker).");
}

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json());

app.get('/health', (req: Request, res: Response) => {
  res.status(200).json({ status: 'healthy', service: 'wlsb-lso-mock' });
});


const eventGenerator = new EventGeneratorService(GEMINI_API_KEY);
const dividendUpdater = new DividendUpdaterService();

// TAREA generador (normal)
console.log('--- EJECUTANDO TAREA DE GENERADOR DE ARRANQUE: Generando eventos... ---');
eventGenerator.start()
  .then(() => {
    console.log('--- TAREA DE ARRANQUE completada: Eventos generados. ---');
  })
  .catch((err) => {
    console.error('--- TAREA DE ARRANQUE falló: ---', err);
  });

// TAREA generador (programada)
console.log('Programando futuras tareas de generación de eventos para las 4 AM del lunes.');
cron.schedule('0 4 * * 1', () => {
  console.log('--- INICIANDO TAREA SEMANAL: Generando eventos... ---');
  eventGenerator.start()
    .then(() => {
      console.log('--- TAREA SEMANAL completada. ---');
    })
    .catch((err) => {
      console.error('--- TAREA SEMANAL falló: ---', err);
    });
}, {
  timezone: "America/Montevideo" 
});

console.log('Iniciando el actualizador de dividendos');
dividendUpdater.start();

// Start server
app.listen(PORT, () => {
  console.log(`WLSB LSO Mock Service running on port ${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/health`);
});