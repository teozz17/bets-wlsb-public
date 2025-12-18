import 'dotenv/config';
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';

import { connectDatabase } from './config/postgresdb';
import { bootstrapSchema } from './database/bootstrap';
import { setupSocketIO } from './config/socketio';
import { connectMongoDB, disconnectMongoDB } from './config/mongodb';
import { eventConsumer } from './services/eventConsumer';
import { postgresSyncService } from './services/postgresSyncService';
import { initializeNotifications } from './services/notifications/notificationConfig';
import { requireRoles } from './middleware/auth.middleware';
import authRoutes from './routes/auth.routes';
import eventRoutes from './routes/events.routes';
import walletRoutes from './routes/wallet.routes';
import betRoutes from './routes/bets.routes';
import resultRoutes from './routes/results.routes';
import criteriaRoutes from './routes/criteria.routes';
import profitabilityRoutes from './routes/profitability.routes';
import adminRoutes, { generateDevToken } from './routes/admin.routes';
import generateAndSaveToken from './routes/admin.routes'
import { eventNotifierService } from './services/eventNotifier.service';
import { generateLoadUsers } from './script/generate_users'

const app = express();
const PORT = process.env.PORT || 3002;

app.use(cors({
  origin: ['http://localhost:4200', 'https://localhost:4200', 'http://localhost', 'https://localhost'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'Origin', 'X-Requested-With']
}));
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" }
}));

app.use(express.json());
app.set('trust proxy', true);

const requireUser = requireRoles(['user']);
const requireFiscal = requireRoles(['fiscal']);
const requireUserOrFiscal = requireRoles(['user', 'fiscal']);

app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'healthy', service: 'wlsb-core' });
});

app.use('/api/auth', authRoutes);

app.use('/api/events', requireUserOrFiscal, eventRoutes);
app.use('/api/bets', requireUser, betRoutes);
app.use('/api/wallet', requireUser, walletRoutes);
app.use('/api/results', requireFiscal, resultRoutes);
app.use('/api/criteria', requireFiscal, criteriaRoutes);
app.use('/api/profitability', requireFiscal, profitabilityRoutes);
app.use('/api/admin', requireFiscal, adminRoutes);

const httpServer = setupSocketIO(app);

//Generación de Token de Prueba TODO

const startServer = async () => {
  try {
        console.log('Iniciando servicios de base de datos...');
        
        await connectMongoDB();
        await connectDatabase();
        
        await bootstrapSchema();
        
        console.log('Iniciando EventConsumer (Rabbit)...');
        eventConsumer.start();
        
        console.log('Iniciando SyncService (Mongo->Postgres)...');
        postgresSyncService.start();

        console.log('Iniciando EventNotifier...');
        eventNotifierService.start();
        
        initializeNotifications();

        if (process.env.NODE_ENV !== 'production') {
          await generateDevToken();
        }

        //await generateLoadUsers();

        httpServer.listen(PORT, () => {
          console.log(`WLSB Core Service corriendo en puerto ${PORT}`);
          console.log(`Health check: http://localhost:${PORT}/health`);
        });
        
      } catch (error) {
        console.error('Error fatal al iniciar el servidor:', error);
        process.exit(1);
    }
};

startServer();

const shutdown = async (signal: string) => {
  console.log(`\n[${signal}] recibido, cerrando servicios...`);
  
  postgresSyncService.stop();
  await postgresSyncService.close();
  
  await disconnectMongoDB();

  console.log('Servicios cerrados. Saliendo.');
  process.exit(0);
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));