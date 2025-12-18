import express, { Response, Request } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import { resultService } from '../services/resultService';
import { notificationManager } from '../services/notifications/notificationConfig';
import { elasticLogger } from '../services/elasticLogger';

const router = express.Router();

interface SubmitResultResponse {
    event: any; 
    result: any; 
}

/**
 * Ingreso de Resultado
 */
router.post('/', async (req: AuthRequest, res: Response) => {
    const startTime = Date.now();
    const { eventId, localGoals, visitorGoals } = req.body;
    const fiscalId = req.userId;

    let httpStatus = 500;
    let dbStatus = 'FAILURE';
    let errorMessage = 'Error interno al procesar el resultado.';
    let notificationsSent = false;
    
    let dbLatency = 0; 
    let notificationsLatency = 0;
    let result: any = null;
    let event: any = null;
    
    if (!fiscalId) {
        return res.status(401).json({ error: 'Fiscal no autenticado' });
    }
    if (!eventId || localGoals === undefined || visitorGoals === undefined) {
        return res.status(400).json({ error: 'Faltan eventId, localGoals o visitorGoals' });
    }
    const lg = parseInt(localGoals, 10);
    const vg = parseInt(visitorGoals, 10);
    if (isNaN(lg) || isNaN(vg) || lg < 0 || vg < 0) {
        return res.status(400).json({ error: 'Goles deben ser números enteros positivos' });
    }

    const dbStartTime = Date.now();

    try {
        const response: SubmitResultResponse = await resultService.submitResult(fiscalId, eventId, lg, vg);
        
        event = response.event;
        result = response.result;
        
        dbLatency = Date.now() - dbStartTime;
        dbStatus = 'SUCCESS';

        const notificationsStartTime = Date.now();
        await notificationManager.sendEventReport({
            eventName: `${event.local_team} vs ${event.visitor_team}`,
            championship: event.championship,
            result: `${result.local_goals} - ${result.visitor_goals}`,
            totalBets: result.total_bets,
            winningBets: result.total_winning_bets,
            totalReceived: result.total_amount_received,
            totalPaid: result.total_amount_paid,
            profitability: result.profitability
        });
        notificationsLatency = Date.now() - notificationsStartTime;
        notificationsSent = true;
        
        httpStatus = 200;
        errorMessage = `Evento ${eventId} finalizado y pagado con éxito.`;

        console.log('[ResultRoute] Reporte de evento enviado a servicios de notificación.');
        
        res.status(httpStatus).json({ 
            message: errorMessage,
            report: result
        });

    } catch (error) {
        const totalLatency = Date.now() - startTime;
        dbLatency = Date.now() - dbStartTime;

        const errMsg = error instanceof Error ? error.message : 'Error desconocido';
        const dbErrorCode = (error as any)?.parent?.code || 'N/A';
        
        httpStatus = errMsg.includes('finalizado') || errMsg.includes('cerrado') ? 409 : 500;
        
        console.error(`[ResultRoute] Error al procesar resultado: ${errMsg}`);
        
        await elasticLogger.log('ERROR', `Event Payout Transaction Failed: ${errMsg}`, {
            userId: fiscalId,
            event_id: eventId,
            transaction_type: 'EVENT_PAYOUT',
            latency_ms: totalLatency,
            db_latency_ms: dbLatency,
            db_status: 'FAILURE',
            db_error_code: dbErrorCode,
            http_status: httpStatus
        });
        
        return res.status(httpStatus).json({ error: errMsg });

    } finally {
        const totalLatency = Date.now() - startTime;
        
        await elasticLogger.log(dbStatus === 'SUCCESS' ? 'INFO' : 'WARN', 
            `Payout Process Complete`,
            {
                userId: fiscalId,
                event_id: eventId,
                transaction_type: 'EVENT_PAYOUT',
                latency_ms: totalLatency,
                db_latency_ms: dbLatency,
                notifications_latency_ms: notificationsLatency,
                profitability: result?.profitability,
                total_bets: result?.total_bets,
                
                db_status: dbStatus,
                notifications_success: notificationsSent,
                http_status: dbStatus === 'SUCCESS' ? 200 : httpStatus
            }
        );
    }
});

export default router;