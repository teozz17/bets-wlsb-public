import * as amqp from 'amqplib/callback_api';
import crypto from 'crypto';

const amqpUrl = process.env.AMQP_URL || 'amqp://user:password@localhost';

function signMessage(payload: any, secret: string) {
  const json = JSON.stringify(payload);
  return crypto.createHmac('sha256', secret).update(json).digest('hex');
}

class MessageBroker {
  private channel: amqp.Channel | null = null;
  public readonly eventExchange = 'lso_events';

  constructor() {
    this.connect();
  }

  private connect() {
    amqp.connect(amqpUrl, (error0, connection) => {
      if (error0) {
        console.error('[MessageBroker] Error de conexión:', error0.message);
        // Reintentar conexión después de 10 segundos
        setTimeout(() => this.connect(), 10000);
        return;
      }

      connection.on('error', (err) => {
        console.error('[MessageBroker] Error en conexión AMQP:', err.message);
      });
      connection.on('close', () => {
        console.error('[MessageBroker] Conexión AMQP cerrada, reintentando...');
        this.channel = null;
        setTimeout(() => this.connect(), 10000);
      });

      connection.createChannel((error1, channel) => {
        if (error1) {
          console.error('[MessageBroker] Error al crear canal:', error1.message);
          return;
        }

        channel.assertExchange(this.eventExchange, 'topic', {
          durable: true
        });

        console.log(`[MessageBroker] Conectado y exchange '${this.eventExchange}' asegurado.`);
        this.channel = channel;
      });
    });
  }

  public publish(routingKey: string, message: any) {
    if (!this.channel) {
      console.error('[MessageBroker] No hay canal disponible, mensaje perdido:', message);
      return;
    }

    try {
      const secret = process.env.MESSAGE_SECRET!;
      const systemId = process.env.SYSTEM_ID!;
      
      if (!secret || !systemId) {
        console.error('[MessageBroker] Faltan MESSAGE_SECRET o SYSTEM_ID en las env vars');
        return;
      }

      const payload = {
        systemId,
        timestamp: Date.now(),
        data: message
      };
      
      const signature = signMessage(payload, secret);
      
      const wrappedMessage = {
        ...payload,
        signature
      };

      const messageBuffer = Buffer.from(JSON.stringify(wrappedMessage));
      this.channel.publish(this.eventExchange, routingKey, messageBuffer, {
        persistent: true
      });
      console.log(`[MessageBroker] [x] Sent ${routingKey}:`, wrappedMessage);
    } catch (error) {
      console.error('[MessageBroker] Error al publicar:', error);
    }
  }
}

export const messageBroker = new MessageBroker();