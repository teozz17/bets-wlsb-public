import { GoogleGenerativeAI } from "@google/generative-ai";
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

export class EventGeneratorService {
  private ai: GoogleGenerativeAI;
  private eventCounter = 1;

  constructor(apiKey: string) {
    this.ai = new GoogleGenerativeAI(apiKey);
  }

  async start() {
    console.log('[EventGenerator] Iniciando generación de eventos de IA...');
    await this.generateWeeklyEventsFromAI();
    
    // Proceso de ajuste aleatorio de eventos que aun no han comenzado
    this.startRandomDividendAdjustments();
  }

  /**
   * Permite actualizar los dividendos de eventos que AÚN NO han comenzado.
   * Una vez que el evento comienza, NO se puede actualizar desde aquí.
   */
  async updateDividendsBeforeStart(eventId: string, start_date: string ,newDividends: {
    local_dividend?: number;
    draw_dividend?: number;
    visitor_dividend?: number;
  }) {
    try {
      const eventString = await cacheModule.get(`event:${eventId}:${start_date}`);
      if (!eventString) {
        console.error(`[EventGenerator] Evento ${eventId} no encontrado.`);
        return false;
      }

      const event: IAEvent = JSON.parse(eventString);
      const now = new Date();
      const startDate = new Date(event.start_date);

      if (now >= startDate) {
        console.warn(`[EventGenerator] El evento ${eventId} ya comenzó. No se puede actualizar.`);
        return false;
      }

      const updatedEvent: IAEvent = {
        ...event,
        local_dividend: newDividends.local_dividend ?? event.local_dividend,
        draw_dividend: newDividends.draw_dividend ?? event.draw_dividend,
        visitor_dividend: newDividends.visitor_dividend ?? event.visitor_dividend
      };

      messageBroker.publish('events', updatedEvent);
      
      await cacheModule.set(
        `event:${event.event_id}:${event.start_date}`,
        JSON.stringify(updatedEvent)
      );
      
      console.log(`[EventGenerator] Dividendos del evento ${eventId} actualizados exitosamente.`);
      return true;

    } catch (error: any) {
      console.error(`[EventGenerator] Error actualizando evento ${eventId}:`, error.message);
      return false;
    }
  }

  private async generateWeeklyEventsFromAI() {
    const model = this.ai.getGenerativeModel({ model: "gemini-2.5-flash" });
    const now = new Date();
    
    // Asegurar que sea número
    const eventsToGenerate = parseInt(process.env.EVENTS_TO_GENERATE || '50', 10);
    
    // Calcular dinámicamente
    const futureEvents = Math.floor(eventsToGenerate / 3);
    const liveEvents = eventsToGenerate - futureEvents;
    
    const prompt = `
      Actúa como un proveedor de datos deportivos LSO.
      Tu tarea es generar ${eventsToGenerate} eventos de fútbol ficticios:
      
      - ${liveEvents} eventos "en vivo" (que comenzaron hace 0-90 minutos desde ${now.toISOString()})
      - ${futureEvents} eventos futuros (que comenzarán en las próximas horas o días)
      
      ═══════════════════════════════════════════════════════════
      REGLAS CRÍTICAS PARA DIVIDENDOS
      ═══════════════════════════════════════════════════════════
      
      Para ${eventsToGenerate - 5} eventos NORMALES (la gran mayoría):
      - Dividendos realistas entre 1.20 y 2.85
      - La multiplicación de los tres dividendos (local_dividend * draw_dividend * visitor_dividend) DEBE ser menor a 20
      - Ningún dividendo individual puede ser mayor a 6
      - Ejemplo válido: local=2.5, draw=3.2, visitor=2.1 → multiplicación=16.8 ✓
      
      Para SOLO 5 eventos sospechosos (para testing):
      - 3 eventos con multiplicación > 20 (ej: 3.5 * 3.5 * 2.0 = 24.5)
      - 2 eventos con algún dividendo individual > 6 (ej: local=7.5, draw=2.0, visitor=1.8)
      
      ═══════════════════════════════════════════════════════════
      
      Distribuir eventos entre estas ligas y equipos reales:
      - "Campeonato Uruguayo": Nacional, Peñarol, Liverpool FC, Defensor Sporting, Cerro, Danubio, Wanderers, River Plate, Boston River, Racing
      - "Liga Argentina": Boca Juniors, River Plate, Independiente, Racing, San Lorenzo, Huracán, Rosario Central
      - "Brasileirao": Flamengo, Palmeiras, Sao Paulo, Corinthians, Santos, Gremio, Atletico Mineiro
      - "LaLiga": Real Madrid, Barcelona, Atletico Madrid, Sevilla, Valencia, Villarreal, Real Sociedad
      
      Responde ÚNICAMENTE con un array JSON de ${eventsToGenerate} elementos, sin texto adicional.
      El formato de cada objeto debe ser:
      {
        "local_team": "Nombre Equipo Local",
        "visitor_team": "Nombre Equipo Visitante",
        "championship": "Nombre de la liga",
        "local_dividend": 1.23,
        "draw_dividend": 1.23,
        "visitor_dividend": 1.23,
        "start_date": "YYYY-MM-DDTHH:MM:SSZ"
      }
      
      IMPORTANTE: 
      - Los primeros ${liveEvents} eventos deben tener start_date en el pasado reciente (hace 10-90 minutos)
      - Los últimos ${futureEvents} en el futuro (próximas horas/días)
      - VERIFICA que solo 5 eventos violen las reglas, el resto DEBE cumplirlas
    `;

    let events: Omit<IAEvent, 'event_id'>[] = [];

    try {
      console.log(`[EventGenerator] Contactando a Gemini para generar ${eventsToGenerate} eventos (${liveEvents} en vivo, ${futureEvents} futuros, ~5 para filtrar)...`);
      const result = await model.generateContent(prompt);
      const response = result.response;
      const jsonString = response.text();
      
      // Limpiamos el JSON por si la IA añade ```json ... ```
      const cleanedJsonString = jsonString.replace(/^```json\n|```$/g, '');
      events = JSON.parse(cleanedJsonString);
      console.log(`[EventGenerator] IA generó ${events.length} eventos.`);

    } catch (error: any) {
      console.error('[EventGenerator] Error al generar eventos con IA:', error.message);
      return;
    }

    for (const eventData of events) {
      const event: IAEvent = {
        ...eventData,
        event_id: `E${String(this.eventCounter++).padStart(4, '0')}`,
        finish_date: null,
      };

      try {
        messageBroker.publish('events', event);
        
        await cacheModule.set(
          `event:${event.event_id}:${event.start_date}`,
          JSON.stringify(event)
        );
        
        const startDate = new Date(event.start_date);
        const isLive = now >= startDate;
        console.log(`[EventGenerator] Evento ${event.event_id} ${isLive ? '(EN VIVO)' : '(FUTURO)'} publicado y cacheado.`);

      } catch (error) {
        console.error(`[EventGenerator] Error procesando evento ${event.event_id}:`, error);
      }
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    console.log('[EventGenerator] Generación de eventos completada');
  }

  startRandomDividendAdjustments() {
    console.log('[EventGenerator] Iniciando ajustes aleatorios de dividendos...');
    
    const adjustmentLoop = async () => {
      try {
        await this.performRandomAdjustment();
      } catch (error: any) {
        console.error('[EventGenerator] Error en ajuste aleatorio:', error.message);
      } finally {
        // Próximo ajuste en 5-15 minutos (aleatorio)
        const nextRun = Math.floor(Math.random() * 600000) + 300000;
        setTimeout(adjustmentLoop, nextRun);
      }
    };
    
    adjustmentLoop();
  }

  private async performRandomAdjustment() {
    const keys = await cacheModule.keys('event:*');
    if (keys.length === 0) return;

    const eventStrings = await cacheModule.mget(keys);
    const now = new Date();
    
    const futureEvents = eventStrings
      .filter(Boolean)
      .map(s => JSON.parse(s!))
      .filter((event: IAEvent) => new Date(event.start_date) > now);

    if (futureEvents.length === 0) {
      console.log('[EventGenerator] No hay eventos futuros para ajustar.');
      return;
    }

    //Tomo de 1 a 3 al azar
    const numToAdjust = Math.floor(Math.random() * 3) + 1;
    const shuffled = futureEvents.sort(() => 0.5 - Math.random());
    const eventsToAdjust = shuffled.slice(0, numToAdjust);

    console.log(`[EventGenerator] Ajustando ${eventsToAdjust.length} eventos de forma aleatoria...`);

    const model = this.ai.getGenerativeModel({ model: "gemini-2.5-flash" });
    
    const prompt = `
      Actúa como un operador de casa de apuestas ajustando cuotas.
      
      Te voy a pasar eventos de fútbol que AÚN NO han comenzado.
      Tu tarea es ajustar los dividendos de forma REALISTA como si fueras
      un operador que recibió nueva información (lesiones, análisis, mercado).
      
      REGLAS:
      - Los ajustes deben ser PEQUEÑOS (cambios de ±5% a ±15% máximo)
      - Nunca dejar dividendos menores a 1.01
      - Si subes un dividendo, considera bajar otro para mantener balance
      - Los cambios deben ser sutiles y creíbles
      - Redondear a 2 decimales
      
      Eventos a ajustar:
      ${JSON.stringify(eventsToAdjust, null, 2)}
      
      Devuelve el array JSON completo con los dividendos ajustados.
      Responde SOLO con el JSON, sin explicaciones.
    `;

    try {
      const result = await model.generateContent(prompt);
      const response = result.response;
      const jsonString = response.text();
      const cleanedJsonString = jsonString.replace(/^```json\n|```$/g, '');
      const adjustedEvents: IAEvent[] = JSON.parse(cleanedJsonString);

      for (const adjusted of adjustedEvents) {
        await this.updateDividendsBeforeStart(adjusted.event_id, adjusted.start_date, {
          local_dividend: adjusted.local_dividend,
          draw_dividend: adjusted.draw_dividend,
          visitor_dividend: adjusted.visitor_dividend
        });
      }

      console.log('[EventGenerator] Ajustes aleatorios aplicados con éxito.');

    } catch (error: any) {
      console.error('[EventGenerator] Error aplicando ajustes aleatorios:', error.message);
    }
  }
}