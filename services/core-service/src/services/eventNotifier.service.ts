import { appEventBus, AppEvents } from './eventBus';
import { getSocketIO } from '../config/socketio';

class EventNotifierService {
  private isListening = false;

  constructor() {}

  public start() {
    if (this.isListening) {
      console.log('[EventNotifier] Ya está escuchando');
      return;
    }

    console.log('[EventNotifier] Iniciando listeners...');
    this.listen();
    this.isListening = true;
  }

  private listen() {
    appEventBus.on(AppEvents.EVENT_SYNCED, (event) => {
      console.log(`[EventNotifier] Evento '${AppEvents.EVENT_SYNCED}' recibido. Procesando PUSH.`);
      this.emitDividendUpdate(event);
    });
  }

  private emitDividendUpdate(event: any) {
    const io = getSocketIO();
    
    if (!io) {
      console.error('[EventNotifier] Socket.IO no está disponible aún');
      return;
    }
    
    io.to("global_dividend_feed").emit("dividend_update", event);
    
    console.log(`[EventNotifier] Emitido evento a global_dividend_feed`, event);
  }
}

export const eventNotifierService = new EventNotifierService();