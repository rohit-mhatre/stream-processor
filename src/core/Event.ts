import { v4 as uuidv4 } from 'uuid';

export interface Event {
    id: string;
    timestamp: number;
    type: string;
    data: Record<string, any>;
    metadata?: {
        source?: string;
        priority?: number;
        tags?: string[];
        correlationId?: string;
        [key: string]: any;
    };
}

export class EventBuilder {
    private event: Partial<Event> = {};

    withId(id: string): this {
        this.event.id = id;
        return this;
    }

    withTimestamp(timestamp: number): this {
        this.event.timestamp = timestamp;
        return this;
    }

    withType(type: string): this {
        this.event.type = type;
        return this;
    }

    withData(data: Record<string, any>): this {
        this.event.data = data;
        return this;
    }

    withMetadata(metadata: Event['metadata']): this {
        this.event.metadata = metadata;
        return this;
    }

    build(): Event {
        if (!this.event.type || !this.event.data) {
            throw new Error('Event must have type and data');
        }

        return {
            id: this.event.id || uuidv4(),
            timestamp: this.event.timestamp || Date.now(),
            type: this.event.type,
            data: this.event.data,
            metadata: this.event.metadata,
        };
    }
}
