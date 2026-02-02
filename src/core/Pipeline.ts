import { Event } from './Event';
import { MessageQueue, OverflowStrategy, QueueConfig } from './Queue';
import { FilterStage } from '../stages/Filter';
import { TransformStage } from '../stages/Transform';
import { AggregateStage } from '../stages/Aggregate';
import { RouteStage } from '../stages/Route';
import { WAL } from './WAL';
import { DLQ } from './DLQ';

export interface PipelineConfig {
    name: string;
    stages: Array<{
        type: 'filter' | 'transform' | 'aggregate' | 'route';
        config: any;
    }>;
    queueConfig: QueueConfig;
    walConfig?: {
        enabled: boolean;
        logDir: string;
    };
    dlqConfig?: {
        enabled: boolean;
        logDir: string;
    };
}

export class Pipeline {
    private queue: MessageQueue<Event>;
    private stages: any[] = [];
    private running = false;
    private workers: number = 4;
    private metricsCollector: MetricsCollector;
    private wal?: WAL;
    private dlq?: DLQ;

    constructor(private config: PipelineConfig) {
        this.queue = new MessageQueue(config.queueConfig);
        this.metricsCollector = new MetricsCollector();

        if (config.walConfig?.enabled) {
            this.wal = new WAL(config.walConfig.logDir);
        }

        if (config.dlqConfig?.enabled) {
            this.dlq = new DLQ(config.dlqConfig.logDir);
        }

        this.initializeStages();
    }

    private initializeStages(): void {
        for (const stageCfg of this.config.stages) {
            switch (stageCfg.type) {
                case 'filter':
                    this.stages.push(new FilterStage(stageCfg.config));
                    break;
                case 'transform':
                    this.stages.push(new TransformStage(stageCfg.config));
                    break;
                case 'aggregate':
                    this.stages.push(new AggregateStage(stageCfg.config));
                    break;
                case 'route':
                    this.stages.push(new RouteStage(stageCfg.config));
                    break;
            }
        }
    }

    async ingest(event: Event): Promise<boolean> {
        // Write to WAL first if enabled
        if (this.wal) {
            await this.wal.write(event);
        }
        return this.queue.enqueue(event);
    }

    async start(): Promise<void> {
        if (this.wal) {
            await this.wal.start();
        }

        this.running = true;

        // Start worker loops
        for (let i = 0; i < this.workers; i++) {
            this.startWorker(i);
        }

        console.log(`Pipeline "${this.config.name}" started with ${this.workers} workers`);
    }

    async stop(): Promise<void> {
        this.running = false;
        if (this.wal) {
            await this.wal.stop();
        }
        console.log(`Pipeline "${this.config.name}" stopped`);
    }

    private async startWorker(id: number): Promise<void> {
        while (this.running) {
            const batch = this.queue.dequeueBatch();

            if (batch.length === 0) {
                await this.sleep(10); // Sleep briefly if queue empty
                continue;
            }

            for (const event of batch) {
                await this.processEvent(event);
            }
        }
    }

    private async processEvent(event: Event): Promise<void> {
        const startTime = Date.now();

        try {
            let currentEvent: Event | null = event;

            // Process through each stage
            for (const stage of this.stages) {
                if (!currentEvent) break;

                if (stage instanceof FilterStage) {
                    currentEvent = stage.process(currentEvent);
                } else if (stage instanceof TransformStage) {
                    currentEvent = stage.process(currentEvent);
                } else if (stage instanceof AggregateStage) {
                    currentEvent = stage.process(currentEvent);
                } else if (stage instanceof RouteStage) {
                    const routed = stage.process(currentEvent);
                    // Send to outputs
                    for (const [output, evt] of routed.entries()) {
                        await this.sendToOutput(output, evt);
                    }
                    currentEvent = null; // Routing is terminal for this linear flow
                }
            }

            // If we still have an event after all stages (and no route stage terminated it),
            // we might want to output it to a default sink or just log it.
            if (currentEvent) {
                // Default output?
            }

            // Record metrics
            const duration = Date.now() - startTime;
            this.metricsCollector.recordProcessing(duration);
        } catch (error) {
            console.error('Error processing event:', error);
            this.metricsCollector.recordError();

            if (this.dlq) {
                await this.dlq.push(event, error as Error);
            }
        }
    }

    private async sendToOutput(output: string, event: Event): Promise<void> {
        // Output sending logic (placeholder)
        // console.log(`Sending to ${output}:`, event);
    }

    private sleep(ms: number): Promise<void> {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }

    getMetrics() {
        return this.metricsCollector.getMetrics();
    }
}

class MetricsCollector {
    private totalProcessed = 0;
    private totalErrors = 0;
    private latencies: number[] = [];

    recordProcessing(latencyMs: number): void {
        this.totalProcessed++;
        this.latencies.push(latencyMs);

        // Keep only last 10000 samples
        if (this.latencies.length > 10000) {
            this.latencies = this.latencies.slice(-10000);
        }
    }

    recordError(): void {
        this.totalErrors++;
    }

    getMetrics() {
        const avgLatency =
            this.latencies.reduce((a, b) => a + b, 0) / this.latencies.length || 0;

        return {
            totalProcessed: this.totalProcessed,
            totalErrors: this.totalErrors,
            avgLatencyMs: avgLatency,
            errorRate: this.totalErrors / Math.max(this.totalProcessed, 1),
        };
    }
}
