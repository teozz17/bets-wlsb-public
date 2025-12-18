import express from 'express';
import paymentRoutes from './routes/payment.routes';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3006;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use('/', paymentRoutes);

app.listen(PORT, () => {
    console.log(`\n--- SERVICIO DE PAGO MOCK CORRIENDO ---\n`);
    console.log(`Escuchando en puerto ${PORT}`);
    console.log(`URL de Proceso: http://localhost:${PORT}/deposit`);
    console.log(`URL de Reembolso: http://localhost:${PORT}/refund`);
    console.log(`----------------------------------------\n`);
});

// Nota: Asegúrate de configurar la variable de entorno en tu CORE:
// PAYMENT_SERVICE_URL=http://localhost:3006/process