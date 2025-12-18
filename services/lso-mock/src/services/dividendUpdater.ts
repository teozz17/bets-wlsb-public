import { cacheModule } from '../modules/cacheModule';
import { messageBroker } from '../modules/broker';

interface IAEvent {
  event_id: string;
  local_team: string;
  visitor_team: string;
  championship: string;
  local_dividend: number;
  draw_dividend: number;
  visitor_dividend: number;
  start_date: string;
  finish_date: string | null;
}

export class DividendUpdaterService {
  private intervalId?: NodeJS.Timeout;
  private isRunning: boolean = false;

  start() {
    console.log('[DividendUpdater] Iniciando bucle de actualización (cada 1 min)...');
    
    const runUpdateLoop = async () => {
      if (this.isRunning) {
        console.warn('[DividendUpdater] Ciclo anterior sigue en progreso, saltando.');
        this.intervalId = setTimeout(runUpdateLoop, 60000);
        return;
      }

      this.isRunning = true;
      try {
        await this.updateDividends();
      } catch (error: any) {
        console.error('[DividendUpdater] Error en ciclo de actualización:', error.message);
      } finally {
        this.isRunning = false;
        this.intervalId = setTimeout(runUpdateLoop, 60000);
      }
    };
    runUpdateLoop();
  }

  stop() {
    if (this.intervalId) clearTimeout(this.intervalId);
  }

  private async updateDividends() {
    // Obtener todas las keys de Redis
    const keys = await cacheModule.keys('event:*');
    if (keys.length === 0) {
      console.log('[DividendUpdater] No hay eventos en caché para actualizar.');
      return;
    }

    const eventStrings = await cacheModule.mget(keys);
    const now = new Date();
    const allEvents: IAEvent[] = eventStrings
      .filter(Boolean)
      .map(s => JSON.parse(s!));

    // Filtrar eventos en vivo
    const liveEvents = allEvents.filter(event => {
      if (event.finish_date) return false;

      const startDate = new Date(event.start_date);
      const minutesSinceStart = (now.getTime() - startDate.getTime()) / 60000;
      
      return minutesSinceStart >= 0;
    });

    if (liveEvents.length === 0) {
      console.log('[DividendUpdater] No hay eventos "en vivo" para actualizar.');
      return;
    }

    console.log(`[DividendUpdater] ${liveEvents.length} eventos en vivo encontrados. Actualizando...`);

    const updatedEvents = liveEvents.map(event => {
      const startDate = new Date(event.start_date);
      const currentMinute = Math.floor((now.getTime() - startDate.getTime()) / 60000);

      // Actualizar dividendos con probabilidades aleatorias
      const { local_dividend, draw_dividend, visitor_dividend } = this.simulateMinute(
        event.local_dividend,
        event.draw_dividend,
        event.visitor_dividend
      );

      // Decidir si el partido termina
      const shouldFinish = this.shouldEventFinish(currentMinute);

      return {
        ...event,
        local_dividend,
        draw_dividend,
        visitor_dividend,
        should_finish: shouldFinish
      };
    });

    console.log(`[DividendUpdater] ${updatedEvents.length} eventos actualizados.`);

    for (const event of updatedEvents) {
      try {
        const startDate = new Date(event.start_date);
        const currentMinute = Math.floor((now.getTime() - startDate.getTime()) / 60000);
        const shouldFinish = event.should_finish;
        
        // Remover campo temporal
        const { should_finish, ...eventData } = event;

        if (shouldFinish) {
          eventData.finish_date = now.toISOString();
          console.log(`[DividendUpdater] Evento ${event.event_id} FINALIZA en minuto ${currentMinute}`);
        } else {
          eventData.finish_date = null;
          console.log(`[DividendUpdater] Evento ${event.event_id} continúa (min ${currentMinute})`);
        }

        messageBroker.publish('events', eventData);
        
        await cacheModule.set(
          `event:${event.event_id}:${event.start_date}`,
          JSON.stringify(eventData)
        );


      } catch (error) {
        console.error(`[DividendUpdater] Error procesando ${event.event_id}:`, error);
      }
    }

    console.log('[DividendUpdater] Ciclo de actualización completado.');
  }

  /**
   * Simula un minuto del partido aplicando probabilidades aleatorias
   */
  private simulateMinute(
    localDividend: number,
    drawDividend: number,
    visitorDividend: number
  ): { local_dividend: number; draw_dividend: number; visitor_dividend: number } {
    
    const random = Math.random();

    let newLocal = localDividend;
    let newDraw = drawDividend;
    let newVisitor = visitorDividend;

    if (random < 0.30) {
      // 30% probabilidad: GOL LOCAL
      newLocal = localDividend * 0.6;
      newVisitor = visitorDividend * 1.1;
      newDraw = drawDividend * 1.1;
    } else if (random < 0.45) {
      // 15% probabilidad: GOL VISITANTE (0.30 + 0.15 = 0.45)
      newVisitor = visitorDividend * 0.6;
      newLocal = localDividend * 1.1;
      newDraw = drawDividend * 1.1;
    } else {
      // 55% probabilidad: NO GOL (resto)
      newDraw = drawDividend * 0.9;
      newLocal = localDividend * 1.05;
      newVisitor = visitorDividend * 1.05;
    }

    // Aplicar mínimo de 1.01 y redondear a 2 decimales
    newLocal = Math.max(1.01, parseFloat(newLocal.toFixed(2)));
    newDraw = Math.max(1.01, parseFloat(newDraw.toFixed(2)));
    newVisitor = Math.max(1.01, parseFloat(newVisitor.toFixed(2)));

    return {
      local_dividend: newLocal,
      draw_dividend: newDraw,
      visitor_dividend: newVisitor
    };
  }

  /**
   * Decide aleatoriamente si el partido debe terminar según el minuto actual
   */
  private shouldEventFinish(currentMinute: number): boolean {
    // Antes del minuto 105: no termina
    if (currentMinute < 105) {
      return false;
    }

    // Después del minuto 130: termina obligatoriamente
    if (currentMinute >= 130) {
      return true;
    }

    // Entre minuto 105 y 130: probabilidades crecientes
    let probability = 0;

    if (currentMinute >= 105 && currentMinute <= 110) {
      probability = 0.20; // 20%
    } else if (currentMinute >= 111 && currentMinute <= 115) {
      probability = 0.40; // 40%
    } else if (currentMinute >= 116 && currentMinute <= 120) {
      probability = 0.60; // 60%
    } else if (currentMinute >= 121 && currentMinute <= 125) {
      probability = 0.80; // 80%
    } else if (currentMinute >= 126 && currentMinute <= 129) {
      probability = 0.95; // 95%
    }

    // Decisión aleatoria basada en la probabilidad
    return Math.random() < probability;
  }
}