import * as amqp from 'amqplib/callback_api';
import { IQueue } from './QueueProvider';

export class RabbitMQQueueAdapter<T> implements IQueue<T> {
    private connection: Promise<amqp.Connection>;
    private channel: Promise<amqp.Channel>;
    private queueName: string;

    constructor(queueName: string, connectionUrl: string) {
        this.queueName = queueName;

        this.connection = new Promise((resolve, reject) => {
            amqp.connect(connectionUrl, (err, conn) => {
                if (err) {
                    console.error('[RabbitMQ] Error conectando:', err);
                    return reject(err);
                }
                resolve(conn);
            });
        });

        this.channel = this.connection.then((conn) => {
            return new Promise((resolve, reject) => {
                conn.createChannel((err, ch) => {
                    if (err) {
                        console.error('[RabbitMQ] Error creando canal:', err);
                        return reject(err);
                    }
                    resolve(ch);
                });
            });
        });

        this.channel.then((ch) => {
            ch.assertQueue(queueName, { durable: true });
        }).catch(err => {
            console.error(`[RabbitMQ] Error asegurando cola ${queueName}:`, err);
        });
    }

    async add(data: T): Promise<void> {
        const ch = await this.channel;
        
        const buffer = Buffer.from(JSON.stringify(data));
        
        ch.sendToQueue(this.queueName, buffer, { persistent: true });
    }

    process(callback: (data: T) => Promise<void>): void {
        this.channel.then((ch) => {
            ch.prefetch(1);

            ch.consume(this.queueName, async (msg) => {
                if (msg) {
                    try {
                        const content = msg.content.toString();
                        const data = JSON.parse(content) as T;
                        
                        await callback(data);
                        
                        ch.ack(msg);
                    } catch (error) {
                        console.error(`[RabbitMQ] Error procesando en ${this.queueName}:`, error);
                        ch.nack(msg, false, false);
                    }
                }
            });
        });
    }
}