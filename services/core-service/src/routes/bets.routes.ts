import express, { Request, Response } from 'express';
import { sequelize } from '../config/postgresdb';
import { Event, User, Wallet, Bet, WalletTransaction } from '../models/postgres';
import { AuthRequest } from '../middleware/auth.middleware';
import { cacheModule } from '../config/cacheModule';
import { elasticLogger } from '../services/elasticLogger';

const router = express.Router();

router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId;
    const { eventId } = req.query;

    console.log('[GET /bets] userId:', userId, 'eventId:', eventId);

    if (!userId) {
      return res.status(401).json({ error: 'Usuario no identificado.' });
    }

    const whereClause: any = { user_id: userId };
    
    if (eventId) {
      whereClause.event_id = eventId;
    }

    console.log('[GET /bets] whereClause:', whereClause);

    const bets = await Bet.findAll({
      where: whereClause,
      include: [
        {
          model: Event,
          required: false,
          attributes: ['id', 'core_event_id', 'lso_event_id', 'local_team', 'visitor_team', 'status', 'start_date', 'championship']
        }
      ],
      order: [['created_at', 'DESC']]
    });

    console.log(`[GET /bets] Encontradas ${bets.length} apuestas`);

    res.status(200).json({ bets });

  } catch (error) {
    const errMsg = error instanceof Error ? error.message : 'Error desconocido';
    console.error('Error al obtener apuestas:', error);
    console.error('Stack trace:', error instanceof Error ? error.stack : 'N/A');
    res.status(500).json({ error: 'Error al obtener las apuestas del usuario' });
  }
});

router.post('/', async (req: AuthRequest, res: Response) => {
  const startTime = Date.now();
  const t = await sequelize.transaction();
  const dbStartTime = Date.now();

  let dbStatus = 'FAILURE';
  let httpStatus = 500;
  let errorMessage = 'Unknown error';

  try {
    const { eventId, betOption, amount } = req.body;
    const userId = req.userId;
    const betAmount = parseFloat(amount);


    if (!userId) {
      throw new Error('Usuario no identificado. Token inválido o ausente.');
    }
    if (!eventId || !betOption || !betAmount || betAmount <= 0) {
      throw new Error('Datos de la apuesta inválidos.');
    }
    if (!['local', 'draw', 'visitor'].includes(betOption)) {
      throw new Error('Opción de apuesta inválida.');
    }
    const event = await Event.findByPk(eventId, { transaction: t });

    if (!event) {
      throw new Error('Evento no encontrado.');
    }
    if (!['live', 'upcoming'].includes(event.status)) {
      throw new Error('Las apuestas para este evento están cerradas (pausado o finalizado).');
    }

    let dividend: number;
    switch (betOption) {
      case 'local':   dividend = event.local_dividend; break;
      case 'draw':    dividend = event.draw_dividend; break;
      case 'visitor': dividend = event.visitor_dividend; break;
      default:
        throw new Error('Opcion de apuesta invalida');
    }

    const potentialWinning = betAmount * dividend;

    const wallet = await Wallet.findOne({
      where: { user_id: userId },
      transaction: t,
      lock: t.LOCK.UPDATE 
    });

    if (!wallet) {
      throw new Error('Wallet no encontrado.');
    }
    if (wallet.balance < betAmount) {
      throw new Error('Fondos insuficientes.');
    }

    const balanceBefore = wallet.balance;
    const balanceAfter = balanceBefore - betAmount;
    
    await wallet.update({ balance: balanceAfter }, { transaction: t });

    const newBet = await Bet.create({
      user_id: userId,
      event_id: eventId,
      bet_option: betOption,
      amount: betAmount,
      dividend_at_bet_time: dividend,
      potential_winning: potentialWinning,
      status: 'pending'
    }, { transaction: t });

    await WalletTransaction.create({
      wallet_id: wallet.id,
      transaction_type: 'bet_placed',
      amount: -betAmount,
      balance_before: balanceBefore,
      balance_after: balanceAfter,
      bet_id: newBet.id
    }, { transaction: t });

    await t.commit();
    
    dbStatus = 'SUCCESS';
    httpStatus = 201;
    errorMessage = 'Bet processed successfully';

    const cacheKey = `wallet:${userId}`;
    try {
      await cacheModule.del(cacheKey);
      console.log(`[Cache] Caché de wallet invalidado para ${userId} (apuesta).`);
    } catch (cacheError) {
      console.error(`[Cache] Error al invalidar caché para ${userId}:`, cacheError);
    }

    res.status(201).json({
      message: 'Apuesta realizada con éxito',
      bet: newBet
    });

  } catch (error) {
    await t.rollback();
    
    const latency = Date.now() - startTime;
    const errMsg = error instanceof Error ? error.message : 'Error desconocido';
    const dbErrorCode = (error as any)?.parent?.code || 'N/A';

    const knownErrors = ['Fondos insuficientes', 'Evento no encontrado', 'Datos de la apuesta inválidos', 'Las apuestas para este evento están cerradas'];
    
    await elasticLogger.log('ERROR', `Bet transaction failed: ${errMsg}`, {
          userId: req.userId,
          transaction_type: 'BET_PLACED',
          db_status: dbStatus,
          db_error_code: dbErrorCode
      });
    
    if (knownErrors.some(e => errMsg.includes(e))) {
      res.status(400).json({ error: errMsg });
    } else {
      res.status(500).json({ error: 'Error interno al procesar la apuesta' });
    }
  } finally {
    const totalLatency = Date.now() - startTime;
    const dbLatency = Date.now() - dbStartTime;
    await elasticLogger.log(
      dbStatus === 'SUCCESS' ? 'INFO' : 'ERROR', 
      `Transaction complete: ${errorMessage}`,
      {
          userId: req.userId,
          transaction_type: 'BET_PLACED',
          latency_ms: totalLatency,
          db_latency_ms: dbLatency,
          db_status: dbStatus,
          http_status: httpStatus
      }
    );
  }
});

export default router;