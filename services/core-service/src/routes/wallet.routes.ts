import express, { Request, Response } from 'express';
import { sequelize } from '../config/postgresdb';
import { Wallet, WalletTransaction } from '../models/postgres';
import { AuthRequest } from '../middleware/auth.middleware';
import axios from 'axios';
import { cacheModule } from '../config/cacheModule';
import { elasticLogger } from '../services/elasticLogger';

const router = express.Router();
const PAYMENT_SERVICE_URL = process.env.PAYMENT_SERVICE_URL || "";
const CACHE_TTL_HORA = parseInt(process.env.CACHE_TTL_HORA || '3600', 10);

/**
 * Consultar Saldo
 * GET /me
 */
router.get('/me', async (req: AuthRequest, res: Response) => {
    const startTime = Date.now();
    const userId = req.userId;
    
    let httpStatus = 500;
    let dbStatus = 'FAILURE';
    let cacheHit = false;
    let errorMessage = 'Error interno del servidor';

    if (!userId) {
        return res.status(401).json({ error: 'Usuario no autenticado' });
    }

    const cacheKey = `wallet:${userId}`;
    let dbStartTime = 0;
    let walletData: any = null;

    try {
        const cachedWallet = await cacheModule.get(cacheKey);

        if (cachedWallet) {
            console.log(`[Cache] Sirviendo saldo para ${userId} desde Redis.`);
            cacheHit = true;
            httpStatus = 200;
            walletData = JSON.parse(cachedWallet);
        } else {
            console.log(`[Cache] No se encontró saldo para ${userId}. Buscando en BBDD.`);
            dbStartTime = Date.now();
            
            const wallet = await Wallet.findOne({
                where: { user_id: userId },
                useMaster: false,
            });
            
            dbStatus = 'SUCCESS';
            
            if (!wallet) {
                httpStatus = 404;
                errorMessage = 'Wallet no encontrado';
                throw new Error(errorMessage);
            }

            walletData = {
                balance: wallet.balance,
                currency: wallet.currency
            };
            
            await cacheModule.set(cacheKey, JSON.stringify(walletData), CACHE_TTL_HORA);
            
            httpStatus = 200;
        }

        res.status(httpStatus).json(walletData);

    } catch (error) {
        console.error('Error al consultar saldo:', error);
        httpStatus = httpStatus === 404 ? 404 : 500;
        
        await elasticLogger.log('ERROR', `Wallet Read Failed`, {
            userId: userId,
            transaction_type: 'GET_BALANCE',
            error_details: error instanceof Error ? error.message : String(error),
            cache_hit: cacheHit,
            http_status: httpStatus
        });

        res.status(httpStatus).json({ error: errorMessage });
        
    } finally {
        const totalLatency = Date.now() - startTime;
        const dbLatency = dbStatus === 'SUCCESS' ? Date.now() - dbStartTime : 0;

        await elasticLogger.log('INFO', `Wallet lookup complete`, {
            userId: userId,
            transaction_type: 'GET_BALANCE',
            action: 'GET /me',
            latency_ms: totalLatency,
            db_latency_ms: dbLatency,
            cache_hit: cacheHit,
            db_status: dbStatus,
            http_status: httpStatus
        });
    }
});

/**
 * Depositar Saldo
 * POST /deposit
 */
router.post('/deposit', async (req: AuthRequest, res: Response) => {
    const startTime = Date.now();
    const { amount, cardDetails } = req.body;
    const userId = req.userId;
    const depositAmount = parseFloat(amount);
    const cacheKey = `wallet:${userId}`;
    let httpStatus = 500;
    let dbStatus = 'FAILURE';
    let errorMessage = 'Error de comunicación con la pasarela de pagos';
    let transactionId: string | undefined = undefined; 
    let dbStartTime = 0;
    let paymentLatency = 0;
    let refundSent = false;
    let dbLatency = 0; 

    if (!userId || !depositAmount || depositAmount <= 0 || !cardDetails) {
        return res.status(400).json({ error: 'Datos de depósito inválidos' });
    }
    
    try {
        const paymentStartTime = Date.now();
        const paymentResponse = await axios.post(`${PAYMENT_SERVICE_URL}/deposit`, {
            amount: depositAmount,
            cardDetails: cardDetails
        });
        paymentLatency = Date.now() - paymentStartTime;

        const paymentResult = paymentResponse.data;
        transactionId = paymentResult.transactionId as string || undefined; 

        if (!paymentResult.success) {
            httpStatus = 402; 
            errorMessage = paymentResult.message || paymentResult.error || 'Pago rechazado por la pasarela';
            throw new Error(errorMessage);
        }

        const t = await sequelize.transaction();
        dbStartTime = Date.now();

        try {
            const wallet = await Wallet.findOne({
                where: { user_id: userId },
                transaction: t,
                lock: t.LOCK.UPDATE
            });
            if (!wallet) throw new Error('Wallet no encontrado');

            const balanceBefore = Number(wallet.balance);
            const balanceAfter = balanceBefore + depositAmount;
            
            await wallet.update({ balance: balanceAfter }, { transaction: t });

            await WalletTransaction.create({
                wallet_id: wallet.id,
                transaction_type: 'deposit',
                amount: +depositAmount,
                balance_before: balanceBefore,
                balance_after: balanceAfter,
                payment_method: 'credit_card',
                payment_gateway_transaction_id: transactionId,
                description: 'Depósito exitoso'
            }, { transaction: t });

            await t.commit(); // ÉXITO: Commit
            
            dbLatency = Date.now() - dbStartTime; 
            dbStatus = 'SUCCESS';

            try {
                await cacheModule.del(cacheKey);
            } catch (cacheError) {
                console.error(`[Cache] Error al invalidar caché:`, cacheError);
            }

            httpStatus = 200;
            errorMessage = 'Depósito realizado con éxito';

            res.status(httpStatus).json({
                message: errorMessage,
                newBalance: balanceAfter
            });

        } catch (dbError) {
            await t.rollback();
            
            dbLatency = Date.now() - dbStartTime; 

            if (transactionId) {
                await axios.post(`${PAYMENT_SERVICE_URL}/refund`, { id: transactionId });
                refundSent = true;
            }
            
            httpStatus = 500;
            errorMessage = 'Error al acreditar el saldo. El pago será reembolsado.';
            throw dbError; 
        }

    } catch (gatewayOrDbError) {
        const isDbError = (gatewayOrDbError as any)?.name?.startsWith('Sequelize') || (gatewayOrDbError as any)?.parent?.code;
        const dbErrorCode = isDbError ? (gatewayOrDbError as any)?.parent?.code || '500_DB_FAIL' : 'N/A';
        await elasticLogger.log('ERROR', `Deposit failed: ${errorMessage}`, {
            userId: userId,
            transaction_type: 'DEPOSIT',
            gateway_id: transactionId,
            error_details: gatewayOrDbError instanceof Error ? gatewayOrDbError.message : String(gatewayOrDbError),
            db_error_code: dbErrorCode,
            http_status: httpStatus
        });
        res.status(httpStatus).json({ error: errorMessage });

    } finally {
        const totalLatency = Date.now() - startTime;
        await elasticLogger.log(dbStatus === 'SUCCESS' ? 'INFO' : 'WARN', 
            `Deposit Process Complete`,
            {
                userId: userId,
                transaction_type: 'DEPOSIT',
                latency_ms: totalLatency,
                payment_latency_ms: paymentLatency,
                db_latency_ms: dbLatency,
                db_status: dbStatus,
                refund_attempted: refundSent,
                http_status: httpStatus
            }
        );
    }
});

export default router;