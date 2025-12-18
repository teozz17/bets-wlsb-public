import { RabbitMQQueueAdapter } from './providers/RabbitQueueAdapter';
import { IQueue } from './providers/QueueProvider';

export class QueueFactory {
    
    static getQueueFactory<T>(queueName: string): IQueue<T> {
        const queueType = process.env.QUEUE_TYPE;
        
        const internalUrl = process.env.AMQP_INTERNAL_URL || 'amqp://user:password@localhost:5673';

        switch (queueType) {
            case 'RABBITMQ':
                return new RabbitMQQueueAdapter<T>(queueName, internalUrl);
            default:
                throw new Error(`Unsupported queue type: ${queueType}`);
        }
    }
}