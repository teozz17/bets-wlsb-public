import { Injectable } from '@angular/core';
import { io, Socket } from 'socket.io-client';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

// socket.service.ts
@Injectable({
  providedIn: 'root'
})
export class SocketService {
  private socket: Socket | null = null;
  private readonly socketUrl: string;
  private isSubscribed = false; // ⬅️ NUEVO

  constructor() {
    this.socketUrl = environment.socketUrl || 'http://localhost';
    this.connect();
  }

  private connect(): void {
    try {
      console.log('[SocketService] Iniciando conexión a:', this.socketUrl);

      this.socket = io(this.socketUrl, {
        path: '/socket.io/',
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionAttempts: 10
      });

      this.socket.on('connect', () => {
        console.log('[SocketService] CONECTADO! ID:', this.socket?.id);
        
        if (this.isSubscribed) {
          this.socket?.emit('subscribe-all-updates');
        }
      });

      this.socket.on('disconnect', (reason) => {
        console.warn('[SocketService] Desconectado:', reason);
        if (reason === 'io server disconnect') {
          this.socket?.connect();
        }
      });

      this.socket.on('connect_error', (error) => {
        console.error('[SocketService] Error de conexión:', error.message);
      });

    } catch (error) {
      console.error('[SocketService] Error fatal:', error);
    }
  }

  subscribeToAllUpdates(): void {
    this.isSubscribed = true;
    
    if (this.socket?.connected) {
      console.log('[SocketService] Suscribiendo a actualizaciones...');
      this.socket.emit('subscribe-all-updates');
    } else {
      console.log('[SocketService] Esperando conexión para suscribirse...');
    }
  }

  onDividendUpdate(): Observable<any> {
    return new Observable(observer => {
      if (!this.socket) {
        observer.error('Socket no inicializado');
        return;
      }

      const handler = (data: any) => {
        observer.next(data);
      };

      this.socket.on('dividend_update', handler);

      return () => {
        console.log('[SocketService] Limpiando listener dividend_update');
        this.socket?.off('dividend_update', handler);
      };
    });
  }

  disconnect(): void {
    if (this.socket) {
      this.isSubscribed = false;
      this.socket.disconnect();
    }
  }
}