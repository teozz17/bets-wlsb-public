import express, { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import { sequelize } from '../config/postgresdb';
import { QueryTypes } from 'sequelize';
import { notificationManager } from '../services/notifications/notificationConfig';
import { elasticLogger } from '../services/elasticLogger';

const router = express.Router();

/**
 * Interfaz para los datos que vienen de la VISTA de SQL
 */
interface WeeklyReportData {
  week_start: string;
  total_events: number;
  finished_events: number;
  pending_events: number;
  total_bets: number;
  total_winning_bets: number;
  total_amount_received: number;
  total_amount_paid: number;
  total_profitability: number;
}

/**
 * Endpoint para generar y enviar el reporte semanal a través de los canales de notificación configurados
 */
router.post('/weekly-report', async (req: AuthRequest, res: Response) => {
    const startTime = Date.now();
    const userId = req.userId || 'system';
    
    let dbStartTime = Date.now(); 
    let httpStatus = 500;
    let dbStatus = 'FAILURE';
    let errorMessage = 'Error interno al consultar el reporte.';
    let reportData: WeeklyReportData | null = null;
    let notificationsSent = false;
    
    let dbLatency = 0; 
    let notificationsLatency = 0; 

    console.log('[Profitability] Solicitud de reporte semanal recibida...');
    
    try {
        reportData = await sequelize.query<WeeklyReportData>(
            `SELECT * FROM weekly_profitability_report LIMIT 1`, 
            {
                type: QueryTypes.SELECT,
                useMaster: false,
                plain: true
            }
        ) as WeeklyReportData | null;
        
        dbStatus = 'SUCCESS';
        dbLatency = Date.now() - dbStartTime;

        if (!reportData) {
            httpStatus = 404;
            errorMessage = 'No se encontraron datos para el reporte semanal.';
            throw new Error(errorMessage);
        }

        // Envía a través de todos los servicios de notificación configurados
        const notificationsStartTime = Date.now(); 
        await notificationManager.sendWeeklyReport(reportData);
        notificationsLatency = Date.now() - notificationsStartTime;

        notificationsSent = true;
        httpStatus = 202;
        errorMessage = 'Reporte semanal solicitado. Se enviará a través de los canales configurados.';

        res.status(httpStatus).json({
            message: errorMessage,
            data: reportData
        });

    } catch (error) {
        const dbErrorCode = (error as any)?.parent?.code || 'N/A';
        const isDbError = (error as any)?.name === 'SequelizeDatabaseError';

        if (isDbError) {
             errorMessage = `DB Error: ${dbErrorCode}`;
        }

        if (httpStatus === 500) {
            await elasticLogger.log('ERROR', `Weekly Report generation failed`, {
                userId: userId,
                transaction_type: 'REPORT_GENERATION',
                error_details: errorMessage,
                db_error_code: dbErrorCode,
                http_status: 500
            });
        }
        
        return res.status(httpStatus).json({ error: errorMessage });

    } finally {
        const totalLatency = Date.now() - startTime;
        
        await elasticLogger.log(
            dbStatus === 'SUCCESS' && notificationsSent ? 'INFO' : 'WARN', 
            `Weekly Report Processed`,
            {
                userId: userId,
                transaction_type: 'REPORT_GENERATION',
                action: 'POST /weekly-report',
                latency_ms: totalLatency,
                db_latency_ms: dbStatus === 'SUCCESS' ? dbLatency : undefined,
                notifications_latency_ms: notificationsSent ? notificationsLatency : 0,
                
                db_status: dbStatus,
                notifications_success: notificationsSent,
                total_events_in_report: reportData?.total_events || 0,
                http_status: httpStatus
            }
        );
    }
});

export default router;