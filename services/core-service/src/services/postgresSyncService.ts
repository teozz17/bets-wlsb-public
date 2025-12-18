import { EventModel } from '../models/mongo/event.model';
import { sequelize } from '../config/postgresdb';
import { QueryTypes } from 'sequelize';
import { appEventBus, AppEvents } from './eventBus';
import { elasticLogger } from './elasticLogger';

/**
 * Servicio que sincroniza eventos ACEPTADOS desde MongoDB a PostgreSQL.
 * Solo los eventos que pasaron la validación se sincronizan.
 */
export class PostgresSyncService {
  private syncIntervalId?: NodeJS.Timeout;

  start() {
    console.log('[PostgresSync] Iniciando sincronización periódica cada 30 segundos...');
    
    this.syncPendingEvents();
    
    this.syncIntervalId = setInterval(() => {
      this.syncPendingEvents();
    }, 30000);
  }

  stop() {
    if (this.syncIntervalId) {
      clearInterval(this.syncIntervalId);
    }
  }

  /**
   * Sincroniza eventos que están aceptados pero no sincronizados
   */
  private async syncPendingEvents() {
    const batchStartTime = Date.now();
    try {
      const pendingEvents = await EventModel.find({
        status: { $in: ['accepted', 'paused', 'finished'] },
        synced_to_postgres: false
      }).limit(100);

      if (pendingEvents.length === 0) {
        console.log('[PostgresSync] No hay eventos pendientes de sincronizar.');
        return;
      }

      console.log(`[PostgresSync] Sincronizando ${pendingEvents.length} eventos...`);

      await elasticLogger.log('INFO', `Sync Batch Started`, {
          transaction_type: 'SYNC_BATCH',
          batch_size: pendingEvents.length
      });

      let successCount = 0;
      let failureCount = 0;

      for (const event of pendingEvents) {
        try {
            await this.syncEventToPostgres(event);
            successCount++;
        } catch (e) {
            failureCount++;
            console.error(`[PostgresSync] Error fatal al sincronizar ${event.core_event_id}. Continuando.`, e);
        }
      }

      console.log(`[PostgresSync] ${pendingEvents.length} eventos procesados.`);

      const totalBatchLatency = Date.now() - batchStartTime;
      await elasticLogger.log('INFO', `Sync Batch Completed`, {
          transaction_type: 'SYNC_BATCH',
          batch_size: pendingEvents.length,
          success_count: successCount,
          failure_count: failureCount,
          latency_ms: totalBatchLatency
      });

    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      console.error('[PostgresSync] Error en sincronización general:', errMsg);

      await elasticLogger.log('ERROR', `Sync Batch Failed`, {
          transaction_type: 'SYNC_BATCH',
          error_details: errMsg
      });
    }
  }

  /**
   * Sincroniza un evento individual a PostgreSQL
   */
  private async syncEventToPostgres(event: any) {
    const startTime = Date.now();
    const transaction = await sequelize.transaction();
    
    let dbStatus = 'FAILURE';
    let actionType = 'UNKNOWN';
    let eventStatus = event.status;
    let dbErrorCode = 'N/A';
    let errorMessage = '';
    let pgEvent: any = null;

    try {
      const existsResult = await sequelize.query(
        `SELECT id, status FROM events WHERE core_event_id = :coreEventId`,
        {
          replacements: { coreEventId: event.core_event_id },
          type: QueryTypes.SELECT,
          useMaster: false,
          transaction
        }
      );

      if (existsResult.length > 0) {
        const eventFromDB = existsResult[0] as { id: number; status: string };
        if (eventFromDB.status === 'finished' || eventFromDB.status === 'force_finished') {
          console.log(`[PostgresSync] Evento ${event.core_event_id} ya está cerrado en PG. Omitiendo.`);
          
          actionType = 'SKIP_FINISHED';
          dbStatus = 'SUCCESS';

          await transaction.commit();
          event.synced_to_postgres = true;
          event.synced_at = new Date();
          await event.save();
          return;
        }

        let query = '';
        let replacements: any = {};
        let newStatus = eventFromDB.status;

        if (event.status === 'finished') {
          newStatus = 'finished';
          actionType = 'UPDATE_FINISH';
          query = `UPDATE events SET 
                    local_dividend = :localDividend,
                    draw_dividend = :drawDividend,
                    visitor_dividend = :visitorDividend,
                    finish_date = :finishDate,
                    status = 'finished',
                    updated_at = NOW()
                   WHERE core_event_id = :coreEventId
                   RETURNING *`;
          replacements = {
            localDividend: event.local_dividend,
            drawDividend: event.draw_dividend,
            visitorDividend: event.visitor_dividend,
            finishDate: event.finish_date,
            coreEventId: event.core_event_id
          };
          
        } else if (event.status === 'paused') {

          if (eventFromDB.status === 'paused') {
              if (eventFromDB.status === 'paused') {
                  console.log(`[PostgresSync] Evento ${event.core_event_id} sigue pausado.`);
                  
                  actionType = 'SKIP_PAUSED';
                  dbStatus = 'SUCCESS';

                  await transaction.commit();
                  
                  event.synced_to_postgres = true;
                  event.synced_at = new Date();
                  await event.save();
                  
                  return;
              }
          }
          newStatus = 'paused';
          actionType = 'UPDATE_PAUSE';
          query = `UPDATE events SET 
                    status = 'paused',
                    updated_at = NOW()
                   WHERE core_event_id = :coreEventId
                   RETURNING *`;
          replacements = { coreEventId: event.core_event_id };

        } else {
          const now = new Date();
          
          if (event.finish_date) {
             newStatus = 'finished';
          } else if (new Date(event.start_date) > now) {
             newStatus = 'upcoming';
          } else {
             newStatus = 'live';
          }
          actionType = 'UPDATE_LIVE';

          query = `UPDATE events SET 
                    local_team = :localTeam,
                    visitor_team = :visitorTeam,
                    championship = :championship,
                    local_dividend = :localDividend,
                    draw_dividend = :drawDividend,
                    visitor_dividend = :visitorDividend,
                    start_date = :startDate,
                    finish_date = NULL,
                    status = :status,
                    updated_at = NOW()
                   WHERE core_event_id = :coreEventId
                   RETURNING *`;

          replacements = {
            localTeam: event.local_team,
            visitorTeam: event.visitor_team,
            championship: event.championship,
            localDividend: event.local_dividend,
            drawDividend: event.draw_dividend,
            visitorDividend: event.visitor_dividend,
            startDate: event.start_date,
            status: newStatus,
            coreEventId: event.core_event_id
          };
        }

        const result: any = await sequelize.query(query, {
          replacements,
          type: QueryTypes.UPDATE,
          transaction,
          useMaster: true
        });
        
        pgEvent = result[0][0];

        console.log(`[PostgresSync] Evento ${event.core_event_id} actualizado a estado: ${newStatus}`);

      } else {
        
        if (event.status === 'paused' || event.status === 'rejected') {
          console.log(`[PostgresSync] Evento NUEVO '${event.status}' ignorado: ${event.core_event_id}`);
          
          actionType = 'SKIP_INVALID_NEW';
          dbStatus = 'SUCCESS';

          await transaction.commit();
          event.synced_to_postgres = true;
          event.synced_at = new Date();
          await event.save();
          return;
        }

        actionType = 'INSERT';
        const now = new Date();
        let status: string;
        
        if (event.finish_date) {
          status = 'finished';
        } else if (new Date(event.start_date) > now) {
          status = 'upcoming';
        } else {
          status = 'live';
        }

        const result: any = await sequelize.query(`
          INSERT INTO events (
            core_event_id, lso_event_id, local_team, visitor_team, 
            championship, local_dividend, draw_dividend, visitor_dividend, 
            start_date, finish_date, status, created_at, updated_at
          ) VALUES (
            :coreEventId, :lsoEventId, :localTeam, :visitorTeam, 
            :championship, :localDividend, :drawDividend, :visitorDividend, 
            :startDate, :finishDate, :status, NOW(), NOW()
          )
          ON CONFLICT (core_event_id) DO NOTHING
          RETURNING *
        `, {
          replacements: {
            coreEventId: event.core_event_id,
            lsoEventId: event.lso_event_id,
            localTeam: event.local_team,
            visitorTeam: event.visitor_team,
            championship: event.championship,
            localDividend: event.local_dividend,
            drawDividend: event.draw_dividend,
            visitorDividend: event.visitor_dividend,
            startDate: event.start_date,
            finishDate: event.finish_date,
            status
          },
          type: QueryTypes.INSERT,
          transaction,
          useMaster: true
        });

        pgEvent = result[0][0];
        console.log(`[PostgresSync] Evento NUEVO insertado: ${event.core_event_id} (${status})`);
      }

      await transaction.commit();
      dbStatus = 'SUCCESS';

      if (pgEvent) {
          appEventBus.emit(AppEvents.EVENT_SYNCED, pgEvent);
      }

      event.synced_to_postgres = true;
      event.synced_at = new Date();
      await event.save();

    } catch (error) {
      await transaction.rollback();
      
      dbStatus = 'FAILURE';
      errorMessage = error instanceof Error ? error.message : String(error);
      dbErrorCode = (error as any)?.parent?.code || 'N/A';

      const errMsg = error instanceof Error ? error.message : String(error);
      console.error(`[PostgresSync] Error sincronizando evento ${event.core_event_id}:`, errMsg);
      throw error; 
    } finally {
        const latency = Date.now() - startTime;
        await elasticLogger.log(
            dbStatus === 'SUCCESS' ? 'INFO' : 'ERROR', 
            `Sync Operation: ${actionType}`,
            {
                core_event_id: event.core_event_id,
                transaction_type: 'SYNC_EVENT',
                action_type: actionType,
                latency_ms: latency, 
                db_status: dbStatus,
                db_error_code: dbErrorCode,
                error_details: errorMessage || undefined,
                event_status: eventStatus
            }
        );
    }
  }

  /**
   * Cierra las conexiones (llamado en shutdown)
   */
  async close() {
    await sequelize.close();
    console.log('[PostgresSync] Sequelize cerrado');
  }
}

export const postgresSyncService = new PostgresSyncService();

// Mapa mental que me hice en un notepad
// Evento - FUTURO
// 	status -> upcoming.
// 		Cuando arranca me envian el update -> pausado? Si -> status: pausado. Espero Update.
// 													   No -> tiene finish date? Si -> stauts:finished (no lo vuelvo a traer)
// 																			    No -> arranco ? No -> status:upcoming
// 																								Si -> status:live
														      