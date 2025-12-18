import { EventEmitter } from 'events';
import { IQueue } from './providers/QueueProvider';
import { IValidationStrategy } from './strategies/IValidationStrategy';
import { EventPipelineContext } from './EventPipelineContext';

export class Pipeline extends EventEmitter {
    private strategies: IValidationStrategy[];
    private queues: { strategy: IValidationStrategy, queue: IQueue<EventPipelineContext> }[];
    private finalQueue: IQueue<EventPipelineContext>;
    private rejectedQueue: IQueue<EventPipelineContext>;

    constructor(
        strategies: IValidationStrategy[], 
        queueFactory: (name: string) => IQueue<EventPipelineContext>
    ) {
        super();
        this.strategies = strategies;
        this.queues = [];
        
        this.finalQueue = queueFactory('pipeline-final-accepted');
        this.rejectedQueue = queueFactory('pipeline-rejected');

        this.setupTopology(queueFactory);
    }

    private setupTopology(queueFactory: (name: string) => IQueue<EventPipelineContext>): void {
        this.strategies.forEach((strategy, index) => {
            const queueName = `filter-${index}-${strategy.name.toLowerCase()}`;
            const queue = queueFactory(queueName);

            this.queues.push({ strategy, queue });

            queue.process(async (ctx: EventPipelineContext) => {
                try {
                    const resultCtx = await strategy.execute(ctx);

                    if (!resultCtx.isValid) {
                        console.log(`[Pipeline] Evento rechazado en ${strategy.name}. Enviando a RejectedQueue.`);
                        await this.rejectedQueue.add(resultCtx);
                    } else {
                        await this.enqueueNext(index, resultCtx);
                    }
                } catch (error) {
                    console.error(`Error crítico en estrategia ${strategy.name}`, error);
                    this.emit('errorInFilter', error, ctx);
                }
            });
        });
    }

    private async enqueueNext(currentIndex: number, ctx: EventPipelineContext): Promise<void> {
        const nextStep = this.queues[currentIndex + 1];

        if (nextStep) {
            await nextStep.queue.add(ctx);
        } else {
            await this.finalQueue.add(ctx);
            this.emit('finalOutput', ctx);
        }
    }

    public async processInput(ctx: EventPipelineContext): Promise<void> {
        if (this.queues.length > 0) {
            await this.queues[0].queue.add(ctx);
        } else {
            await this.finalQueue.add(ctx);
        }
    }
    
    public onAccepted(callback: (ctx: EventPipelineContext) => Promise<void>) {
        this.finalQueue.process(callback);
    }

    public onRejected(callback: (ctx: EventPipelineContext) => Promise<void>) {
        this.rejectedQueue.process(callback);
    }
}