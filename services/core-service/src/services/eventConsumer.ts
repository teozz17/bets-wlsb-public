import * as amqp from 'amqplib/callback_api';
import * as crypto from 'crypto';
import { EventModel } from '../models/mongo/event.model';
import { DividendHistoryModel } from '../models/mongo/dividendHistory.model';
import { Pipeline } from '../pipeline/Pipeline';
import { QueueFactory } from '../pipeline/QueueFactory';
import { EventPipelineContext } from '../pipeline/EventPipelineContext';
import { 
  StructureValidationStrategy, 
  DynamicRulesStrategy 
} from '../pipeline/strategies/ConcreteStrategies';
import { elasticLogger } from './elasticLogger';

const amqpUrl = process.env.AMQP_URL || 'amqp://user:password@localhost:5672';

function verifyMessageSignature(wrappedMessage: any, secret: string): boolean {
  if (!wrappedMessage.signature) return false;
  const { signature, ...payload } = wrappedMessage;
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(JSON.stringify(payload))
    .digest('hex');
  
  try {
    return crypto.timingSafeEqual(
      Buffer.from(signature, 'hex'),
      Buffer.from(expectedSignature, 'hex')
    );
  } catch { return false; }
}

function generateCoreEventId(eventData: any): string {
  const { start_date, local_team, visitor_team, championship } = eventData;
  if (!start_date || !local_team || !visitor_team || !championship) {
    throw new Error('Datos insuficientes para generar ID.');
  }
  const uniqueString = `${start_date}|${local_team}|${visitor_team}|${championship}`;
  return crypto.createHash('sha256').update(uniqueString).digest('hex');
}

function calculateEventMinute(startDate: Date): number | undefined {
    const now = new Date();
    const diffMs = now.getTime() - startDate.getTime();
    const minutes = Math.floor(diffMs / 60000);
    return minutes >= 0 ? minutes : undefined;
}

class EventConsumer {
  private channel: amqp.Channel | null = null;
  private readonly eventExchange = 'lso_events';
  private readonly queueName = 'core_service_events_queue'; // Cola de entrada (Proveedor externo podria ser de la nube)
  private readonly bindingKey = 'events';
  
  private pipeline: Pipeline;

  constructor() {
    const strategies = [
        new StructureValidationStrategy(), 
        new DynamicRulesStrategy()           
    ];

    // Inicializamos el Pipeline
    this.pipeline = new Pipeline(
        strategies, 
        (name) => QueueFactory.getQueueFactory<EventPipelineContext>(name)
    );

    this.setupPipelineConsumers();
  }

  start() {
    const messageSecret = process.env.MESSAGE_SECRET;
    if (!messageSecret) {
      console.error('[EventConsumer] Fatal: Falta MESSAGE_SECRET.');
      process.exit(1);
    }
    console.log('[EventConsumer] Iniciando servicio...');
    this.connect();
  }

  private setupPipelineConsumers() {
    this.pipeline.onAccepted(async (ctx: EventPipelineContext) => {
        console.log(`[Pipeline FIN] ACEPTADO: ${ctx.coreEventId}`);
        await this.persistEventResult(ctx, true);
    });

    this.pipeline.onRejected(async (ctx: EventPipelineContext) => {
        console.warn(`[Pipeline FIN] RECHAZADO: ${ctx.coreEventId}. Razón: ${ctx.rejectionReason}`);
        await this.persistEventResult(ctx, false);
    });

    this.pipeline.on('errorInFilter', (err, ctx) => {
        console.error(`[Pipeline ERROR] Fallo técnico en evento ${ctx?.coreEventId}`, err);
    });
  }

  /**
   * Lógica de MongoDB.
   */
  private async persistEventResult(ctx: EventPipelineContext, isValid: boolean) {
      const { coreEventId, eventData, timestamp, rejectionReason } = ctx;
      const eventDate = new Date(eventData.start_date);
      const persistStartTime = Date.now();

      let finalStatus = isValid ? 'accepted' : 'rejected';
      let isNewEvent = false;

      try {
          let existingEvent = await EventModel.findOne({ core_event_id: coreEventId });

          if (!existingEvent) {
              // === NUEVO EVENTO ===
              const newEvent = new EventModel({
                  core_event_id: coreEventId,
                  lso_event_id: eventData.event_id,
                  local_team: eventData.local_team,
                  visitor_team: eventData.visitor_team,
                  championship: eventData.championship,
                  local_dividend: eventData.local_dividend,
                  draw_dividend: eventData.draw_dividend,
                  visitor_dividend: eventData.visitor_dividend,
                  start_date: eventDate,
                  finish_date: eventData.finish_date ? new Date(eventData.finish_date) : null,
                  received_at: new Date(timestamp),
                  // Si el pipeline dijo true -> accepted, si false -> rejected
                  status: finalStatus, 
                  rejection_reason: rejectionReason || null,
                  synced_to_postgres: false
              });

              await newEvent.save();

              // Historial inicial
              await new DividendHistoryModel({
                  core_event_id: coreEventId,
                  lso_event_id: eventData.event_id,
                  local_dividend: eventData.local_dividend,
                  draw_dividend: eventData.draw_dividend,
                  visitor_dividend: eventData.visitor_dividend,
                  updated_at: new Date(timestamp),
                  event_minute: calculateEventMinute(eventDate)
              }).save();

              console.log(`[DB] Insertado: ${coreEventId} (${newEvent.status})`);

          } else {
              // === ACTUALIZACIÓN DE EVENTO EXISTENTE ===
              const dividendsChanged = 
                  existingEvent.local_dividend !== eventData.local_dividend ||
                  existingEvent.draw_dividend !== eventData.draw_dividend ||
                  existingEvent.visitor_dividend !== eventData.visitor_dividend;

              const newFinishDate = eventData.finish_date ? new Date(eventData.finish_date) : null;

              // Valores Base
              existingEvent.local_dividend = eventData.local_dividend;
              existingEvent.draw_dividend = eventData.draw_dividend;
              existingEvent.visitor_dividend = eventData.visitor_dividend;
              existingEvent.finish_date = newFinishDate;

              if (existingEvent.finish_date) {
                  // Si finalizó, cerramos el evento
                  finalStatus = 'finished'
                  existingEvent.status = 'finished';
                  existingEvent.rejection_reason = null;
                  existingEvent.disabled_reason = null;

              } else if (dividendsChanged) {
                  const isManuallyPaused = existingEvent.status === 'paused' && 
                                           existingEvent.disabled_reason?.includes('Fiscal');

                  if (!isValid) {
                      // UPDATE RECHAZADO POR PIPELINE -> PAUSAR (ya que es un evento que ya existe)
                      if (existingEvent.status !== 'rejected') {
                          existingEvent.status = 'paused';
                          existingEvent.disabled_reason = 'Validación automática (Regla Dinámica)';
                          console.log(`[DB] Update inválido. Evento PAUSADO: ${coreEventId}`);
                      } else {
                          console.log(`[DB] Update inválido. Evento sigue RECHAZADO: ${coreEventId}`);
                      }
                      existingEvent.rejection_reason = rejectionReason;
                      finalStatus = existingEvent.status;
                  } else if (existingEvent.status !== 'accepted' && !isManuallyPaused) {
                      // UPDATE VÁLIDO -> REACTIVAR (si no estaba pausado manualmente)
                      finalStatus = 'accepted';
                      existingEvent.status = 'accepted';
                      existingEvent.rejection_reason = null;
                      existingEvent.disabled_reason = null;
                      console.log(`[DB] Update válido. Evento REACTIVADO: ${coreEventId}`);
                  }
              }

              // Guardar historial si cambiaron dividendos
              if (dividendsChanged) {
                  const changeReason = eventDate > new Date() ? 'pre_match_adjustment' : 'live_update';
                  await new DividendHistoryModel({
                      core_event_id: existingEvent.core_event_id,
                      lso_event_id: eventData.event_id,
                      local_dividend: eventData.local_dividend,
                      draw_dividend: eventData.draw_dividend,
                      visitor_dividend: eventData.visitor_dividend,
                      updated_at: new Date(),
                      event_minute: calculateEventMinute(eventDate),
                      change_reason: changeReason
                  }).save();
              }

              existingEvent.synced_to_postgres = false;
              await existingEvent.save();
          }
      } catch (error) {
          const errMsg = error instanceof Error ? error.message : String(error);
          await elasticLogger.log('ERROR', `MongoDB Persistance Failed: ${errMsg}`, {
                core_event_id: coreEventId,
                action_type: isNewEvent ? 'INSERT' : 'UPDATE',
                db_target: 'MongoDB'
          });
          console.error(`[DB Error] Falló persistencia para ${coreEventId}`, error);
      } finally {
        const persistLatency = Date.now() - persistStartTime;
        await elasticLogger.log(
            finalStatus === 'accepted' ? 'INFO' : 'WARN', 
            `Pipeline Result Processed`,
            {
                core_event_id: coreEventId,
                final_status: finalStatus,
                is_new: isNewEvent,
                validation_passed: isValid,
                rejection_reason: rejectionReason || undefined,
                persist_latency_ms: persistLatency,
                db_target: 'MongoDB'
            }
        );
      }
  }

  // --- Conexión Rabbit

  private connect() {
    amqp.connect(amqpUrl, (error0, connection) => {
      if (error0) {
        console.error('[EventConsumer] Error conexión Ingesta:', error0.message);
        setTimeout(() => this.connect(), 10000);
        return;
      }
      
      connection.on('error', (err) => console.error('[AMQP Ingest Error]', err.message));
      connection.on('close', () => {
        console.warn('[EventConsumer] Conexión Ingesta cerrada. Reintentando...');
        this.channel = null;
        setTimeout(() => this.connect(), 10000);
      });

      connection.createChannel((error1, channel) => {
        if (error1) return console.error('[EventConsumer] Error creando canal:', error1.message);
        
        this.channel = channel;
        channel.assertExchange(this.eventExchange, 'topic', { durable: true });
        channel.assertQueue(this.queueName, { durable: true }, (error2, q) => {
          if (error2) return console.error('[EventConsumer] Error asegurando cola:', error2.message);

          console.log(`[EventConsumer] Escuchando cola de entrada: ${q.queue}`);
          channel.bindQueue(q.queue, this.eventExchange, this.bindingKey);
          channel.prefetch(50);
          
          channel.consume(q.queue, this.onMessageReceived.bind(this));
        });
      });
    });
  }

  private async onMessageReceived(msg: amqp.Message | null) {
    if (!msg) return;

    try {
      const wrappedMessage = JSON.parse(msg.content.toString());
      const messageSecret = process.env.MESSAGE_SECRET!;
      
      if (!verifyMessageSignature(wrappedMessage, messageSecret)) {
        console.warn('[EventConsumer] Firma inválida. Descartando.');
        this.channel?.nack(msg, false, false);
        return;
      }

      const eventData = wrappedMessage.data;
      const coreEventId = generateCoreEventId(eventData);

      //Creo un evento
      const context: EventPipelineContext = {
          coreEventId,
          eventData,
          timestamp: wrappedMessage.timestamp || new Date().toISOString(),
          isValid: true
      };

     //Iniciar el proceso del pipeline
      await this.pipeline.processInput(context);

      console.log(`[Ingesta] Evento enviado al Pipeline: ${coreEventId}`);

      this.channel?.ack(msg);

    } catch (error) {
      console.error('[EventConsumer] Error procesando mensaje entrada:', error);
      this.channel?.nack(msg, false, false);
    }
  }
}

export const eventConsumer = new EventConsumer();