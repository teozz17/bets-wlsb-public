import { sequelize } from '../config/postgresdb';
import {
  Event,
  Wallet,
  Bet,
  WalletTransaction,
  EventResult
} from '../models/postgres';
import { cacheModule } from '../config/cacheModule';
import { Op } from 'sequelize';

class ResultService {

  /**
   * Ingresa un resultado y procesa todos los pagos de apuestas.
   *
   * @param fiscalId El ID del fiscal que ingresa el resultado
   * @param eventId El ID evento
   * @param localGoals Goles del local
   * @param visitorGoals Goles del visitante
   */
  public async submitResult(
    fiscalId: string, 
    eventId: number, 
    localGoals: number, 
    visitorGoals: number
  ) {
    const t = await sequelize.transaction();
    let totalAmountReceived = 0;
    let totalAmountPaid = 0;
    let totalBets = 0;
    let totalWinningBets = 0;

    try {
      let winningOption: 'local' | 'draw' | 'visitor';
      if (localGoals > visitorGoals) {
        winningOption = 'local';
      } else if (localGoals < visitorGoals) {
        winningOption = 'visitor';
      } else {
        winningOption = 'draw';
      }

      console.log(`[ResultService] Procesando evento ${eventId}. Resultado: ${winningOption}`);

      const event = await Event.findByPk(eventId, { transaction: t, lock: t.LOCK.UPDATE });
      if (!event) {
        throw new Error('Evento no encontrado.');
      }
      const existingResult = await EventResult.findOne({
        where: { event_id: eventId },
        transaction: t
      });

      if (existingResult) {
        throw new Error('Este evento ya tiene un resultado procesado y pagado.');
      }

      event.status = 'finished';
      event.fiscal_id = fiscalId;
      await event.save({ transaction: t });

      const pendingBets = await Bet.findAll({
        where: {
          event_id: eventId,
          status: 'pending'
        },
        transaction: t,
        lock: t.LOCK.UPDATE
      });

      totalBets = pendingBets.length;
      console.log(`[ResultService] ${totalBets} apuestas pendientes encontradas.`);

      console.log(`[ResultService] Iniciando proceso de pagar ${pendingBets.length} apuestas para evento ${eventId}`);
      for (const bet of pendingBets) {
        totalAmountReceived += parseFloat(String(bet.amount));

        if (bet.bet_option === winningOption) {
          console.log(`[ResultService] Apuesta GANADORA detectada. BetID: ${bet.id}, UserID: ${bet.user_id}`);
          totalWinningBets++;
          
          const winnings = parseFloat(String(bet.potential_winning));
          totalAmountPaid += winnings; 

          const wallet = await Wallet.findOne({
            where: { user_id: bet.user_id },
            transaction: t,
            lock: t.LOCK.UPDATE
          });

          if (!wallet) {
            console.error(`[ResultService] ¡CRÍTICO! Wallet no encontrado para UserID: ${bet.user_id} (BetID: ${bet.id}). Omitiendo pago.`);
            continue; 
          }

          console.log(`[ResultService] Pagando ${winnings} a WalletID: ${wallet.id} (UserID: ${bet.user_id})`);

          const balanceBefore = parseFloat(String(wallet.balance));
          const balanceAfter = balanceBefore + winnings;
          await wallet.update({ balance: balanceAfter }, { transaction: t });

          await WalletTransaction.create({
            wallet_id: wallet.id,
            transaction_type: 'bet_won',
            amount: winnings,
            balance_before: balanceBefore,
            balance_after: balanceAfter,
            bet_id: bet.id
          }, { transaction: t });

          bet.status = 'won';
          bet.result_processed_at = new Date();
          await bet.save({ transaction: t });

          try {
            await cacheModule.del(`wallet:${bet.user_id}`);
            console.log(`[ResultService] Caché de saldo invalidado para UserID: ${bet.user_id}`);
          } catch (cacheError) {
            console.warn(`[ResultService] Fallo al invalidar caché para UserID: ${bet.user_id}`, cacheError);
          }

        } else {
          console.log(`[ResultService] Apuesta PERDEDORA detectada. BetID: ${bet.id}, UserID: ${bet.user_id}`);
          bet.status = 'lost';
          bet.result_processed_at = new Date();
          await bet.save({ transaction: t });
        }
      }
      console.log(`[ResultService] Finalizado el procesamiento de apuestas para evento ${eventId}.`);

      const profitability = totalAmountReceived - totalAmountPaid;
      const eventResult = await EventResult.create({
        event_id: eventId,
        fiscal_id: fiscalId,
        local_goals: localGoals,
        visitor_goals: visitorGoals,
        result: winningOption,
        total_bets: totalBets,
        total_winning_bets: totalWinningBets,
        total_amount_received: totalAmountReceived,
        total_amount_paid: totalAmountPaid,
        profitability: profitability,
        processed_at: new Date()
      }, { transaction: t });
      await t.commit();
      
      console.log(`[ResultService] Evento ${eventId} finalizado y pagado.`);

      return { event, result: eventResult };

    } catch (error) {
      await t.rollback();
      console.error(`[ResultService] ¡Rollback ejecutado! Error al procesar resultado para evento ${eventId}:`, error);
      throw error;
    }
  }
}

export const resultService = new ResultService();