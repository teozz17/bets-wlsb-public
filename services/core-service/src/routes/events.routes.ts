import express, { Request, Response } from 'express';
import Event from '../models/postgres/event.model';
import { Op } from 'sequelize';
import EventResult from '../models/postgres/eventResult.model';
import { elasticLogger } from '../services/elasticLogger';

const router = express.Router();

/**
 * Listado de eventos
 * Sequelize usará la réplica de 'read' automáticamente.
 */
router.get('/', async (req: Request, res: Response) => {
    const startTime = Date.now();
    
    let dbStartTime = Date.now();
    let httpStatus = 500;
    let dbStatus = 'FAILURE';
    let errorMessage = 'Error fetching events list';

    let liveEvents: Event[] = []; 
    let upcomingEvents: Event[] = [];
    let finishedEvents: Event[] = [];
    let processedResults: EventResult[] = [];
    let finishedWithoutResult: Event[] = [];


    try {
        [liveEvents, upcomingEvents, finishedEvents, processedResults] = await Promise.all([
            Event.findAll({
                where: { 
                    status: { [Op.in]: ['live', 'paused'] } 
                },
                order: [['start_date', 'ASC']],
                useMaster: false, 
            }),

            Event.findAll({
                where: { status: 'upcoming' },
                order: [['start_date', 'ASC']],
                useMaster: false,
            }),

            Event.findAll({
                where: { 
                    status: { [Op.in]: ['finished', 'force_finished'] }
                },
                order: [['start_date', 'DESC']],
                useMaster: false,
            }),

            EventResult.findAll({
                attributes: ['event_id']
            })
        ]);
        
        dbStatus = 'SUCCESS';
        const dbLatency = Date.now() - dbStartTime; 
        
        dbStartTime = dbLatency; 

        const eventsWithResults = new Set(
            processedResults.map(result => (result as any).event_id)
        );

        finishedWithoutResult = finishedEvents.filter(
            event => !eventsWithResults.has(event.id)
        );

        httpStatus = 200;
        errorMessage = 'Success';
        
        res.status(200).json({
            live: liveEvents,
            upcoming: upcomingEvents,
            finishedWithoutResult: finishedWithoutResult
        });

    } catch (error) {
        console.error('Error fetching events list:', error);
        
        const dbErrorCode = (error as any)?.parent?.code || 'N/A';
        
        await elasticLogger.log('ERROR', `Events read failed: ${(error as Error).message}`, {
            endpoint: '/events',
            db_status: 'FAILURE',
            db_error_code: dbErrorCode
        });
        
        res.status(500).json({ error: 'Internal server error' });

    } finally {
        const totalLatency = Date.now() - startTime;
        
        await elasticLogger.log(dbStatus === 'SUCCESS' ? 'INFO' : 'ERROR', 
            `Events list fetch complete`,
            {
                endpoint: '/events',
                transaction_type: 'READ_EVENTS',
                latency_ms: totalLatency,
                db_latency_ms: dbStartTime, 
                db_status: dbStatus,
                http_status: httpStatus,
                total_events: liveEvents.length + upcomingEvents.length + finishedWithoutResult.length
            }
        );
    }
});

/**
 * Detalle de un solo evento
 */
router.get('/:coreEventId', async (req: Request, res: Response) => {
  try {
    const event = await Event.findOne({
      where: { core_event_id: req.params.coreEventId },
      useMaster: false,
    });

    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }

    res.json(event);

  } catch (error) {
    console.error('Error fetching event by ID:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;