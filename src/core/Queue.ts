export enum OverflowStrategy {
    DROP_OLDEST = 'drop_oldest',
    DROP_NEWEST = 'drop_newest',
    BLOCK = 'block',
}

export interface QueueConfig {
    maxSize: number;
    overflowStrategy: OverflowStrategy;
    batchSize: number;
}

export class MessageQueue<T> {
    private queue: T[] = [];
    private readonly config: QueueConfig;
    private blockedPromises: Array<{
        resolve: (value: boolean) => void;
        reject: (error: Error) => void;
        item: T;
    }> = [];

    constructor(config: QueueConfig) {
        this.config = config;
    }

    async enqueue(item: T): Promise<boolean> {
        if (this.queue.length >= this.config.maxSize) {
            return this.handleOverflow(item);
        }

        this.queue.push(item);
        return true;
    }

    private async handleOverflow(item: T): Promise<boolean> {
        switch (this.config.overflowStrategy) {
            case OverflowStrategy.DROP_OLDEST:
                this.queue.shift();
                this.queue.push(item);
                return true;

            case OverflowStrategy.DROP_NEWEST:
                return false;

            case OverflowStrategy.BLOCK:
                return new Promise((resolve, reject) => {
                    this.blockedPromises.push({ resolve, reject, item });

                    setTimeout(() => {
                        const index = this.blockedPromises.findIndex(
                            (p) => p.resolve === resolve
                        );
                        if (index !== -1) {
                            this.blockedPromises.splice(index, 1);
                            reject(new Error('Queue enqueue timeout'));
                        }
                    }, 30000);
                });
        }
    }

    dequeue(): T | undefined {
        const item = this.queue.shift();
        this.processBlocked();
        return item;
    }

    dequeueBatch(size?: number): T[] {
        const batchSize = size || this.config.batchSize;
        const batch = this.queue.splice(0, Math.min(batchSize, this.queue.length));
        if (batch.length > 0) {
            this.processBlocked();
        }
        return batch;
    }

    private processBlocked() {
        while (this.queue.length < this.config.maxSize && this.blockedPromises.length > 0) {
            const { resolve, item } = this.blockedPromises.shift()!;
            this.queue.push(item);
            resolve(true);
        }
    }

    size(): number {
        return this.queue.length;
    }

    isEmpty(): boolean {
        return this.queue.length === 0;
    }

    clear(): void {
        this.queue = [];
        this.blockedPromises.forEach((p) => p.reject(new Error('Queue cleared')));
        this.blockedPromises = [];
    }
}
