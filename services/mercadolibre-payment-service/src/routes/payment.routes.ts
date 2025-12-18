import express, { Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

interface CardDetails {
    number: string;
    cardholderName: string;
    expirationDate: string;
    cvv: string;
}
interface PaymentRequest {
    amount: number;
    cardDetails: CardDetails;
}

function validatePayment(
    cardDetails: CardDetails,
    amount: number
): { valid: boolean; message?: string } {

    const { number, cardholderName, expirationDate, cvv } = cardDetails;
    
    // Validar que todos los campos existan
    if (!number || !cardholderName || !expirationDate || !cvv) {
        return { valid: false, message: 'Faltan campos requeridos en cardDetails.' };
    }
    
    // Número de tarjeta
    const cleanedCardNumber = number.replace(/\s/g, '');
    if (cleanedCardNumber.length !== 16 || !/^\d+$/.test(cleanedCardNumber)) {
        return { valid: false, message: 'Número de tarjeta inválido (debe ser 16 dígitos).' };
    }

    // Nombre del titular
    if (cardholderName.trim().length < 2) {
        return { valid: false, message: 'Nombre del titular inválido.' };
    }

    // Fecha de vencimiento
    const expRegex = /^(0[1-9]|1[0-2])\/\d{2}$/;
    if (!expRegex.test(expirationDate)) {
        return { valid: false, message: 'Formato de fecha de vencimiento inválido (MM/AA).' };
    }

    // Checkear si la tarjeta está vencida
    const [month, year] = expirationDate.split('/');
    const expDate = new Date(2000 + parseInt(year), parseInt(month), 0);
    if (expDate < new Date()) {
        return { valid: false, message: 'Tarjeta expirada.' };
    }

    // CVV validation
    if (!/^\d{3}$/.test(cvv)) {
        return { valid: false, message: 'CVV inválido.' };
    }

    // Monto
    if (amount <= 0 || amount > 100000) {
        return { valid: false, message: 'Monto inválido o fuera de rango.' };
    }

    return { valid: true };
}


/**
 * Endpoint de procesamiento de pago
 * POST /deposit
 */
router.post('/deposit', async (req: Request, res: Response) => {
    const { amount, cardDetails } = req.body as PaymentRequest;

    try {
        if (!amount || !cardDetails) {
            return res.status(400).json({
                success: false,
                message: 'Faltan datos requeridos: amount y cardDetails',
                transactionId: null
            });
        }

        const validationResult = validatePayment(cardDetails, amount);

        if (!validationResult.valid) {
            return res.status(400).json({
                success: false,
                message: validationResult.message,
                transactionId: null
            });
        }

        // Fallo aleatorio
        const randomFailure = Math.random(); 
        if (randomFailure < 0.20) { // 20% de fallos
            console.warn(`[PaymentMock] Pago RECHAZADO aleatoriamente (20% chance). Monto: ${amount}`);
            return res.status(402).json({
                success: false,
                message: 'Error temporal en la comunicación con el emisor',
                transactionId: null
            });
        }

        await new Promise(resolve => setTimeout(resolve, 1000));

        const transactionId = `TXN${uuidv4().replace(/-/g, '').toUpperCase()}`;
        console.log(`[PaymentMock] Pago APROBADO. ID: ${transactionId}. Monto: ${amount}`);

        res.status(200).json({
            success: true,
            message: 'Payment processed successfully',
            transactionId
        });
        
    } catch (error) {
        console.error('Payment processing error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * Endpoint de Reembolso
 */
router.post('/refund', async (req: Request, res: Response) => {
    const { id } = req.body;
    console.log(`[PaymentMock] Solicitud de REEMBOLSO recibida para ID: ${id}`);
    
    res.status(200).json({
        success: true,
        message: `Refund processed successfully for transaction ${id}`
    });
});

export default router;