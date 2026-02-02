import { Event } from '../core/Event';

export interface AggregateConfig {
    groupBy: string[];    // Fields to group by
    window: {
        type: 'tumbling' | 'sliding' | 'session';
        size: number;       // milliseconds
        slide?: number;     // for sliding windows
        gap?: number;       // for session windows
    };
    aggregations: Array<{
        field: string;
        function: 'count' | 'sum' | 'avg' | 'min' | 'max';
        outputField: string;
    }>;
}

interface AggregateState {
    values: number[];
    count: number;
    sum: number;
    min: number;
    max: number;
    startTime: number;
    endTime: number;
}

export class AggregateStage {
    private windows: Map<string, Map<string, AggregateState>> = new Map();

    constructor(private config: AggregateConfig) {
        // Start window cleanup
        setInterval(() => this.cleanupOldWindows(), 1000);
    }

    process(event: Event): Event | null {
        const windowKey = this.getWindowKey(event.timestamp);
        const groupKey = this.getGroupKey(event);

        if (!this.windows.has(windowKey)) {
            this.windows.set(windowKey, new Map());
        }

        const window = this.windows.get(windowKey)!;

        if (!window.has(groupKey)) {
            window.set(groupKey, {
                values: [],
                count: 0,
                sum: 0,
                min: Infinity,
                max: -Infinity,
                startTime: parseInt(windowKey),
                endTime: parseInt(windowKey) + this.config.window.size
            });
        }

        const state = window.get(groupKey)!;

        // Update aggregations
        for (const agg of this.config.aggregations) {
            // If counting, we don't strictly need a field value, but usually we count events.
            if (agg.function === 'count') {
                state.count++;
                continue;
            }

            const value = this.extractValue(event, agg.field);

            if (typeof value === 'number') {
                state.values.push(value);
                if (agg.function !== 'count') { // already handled
                    // For other aggs, we update state
                    // Note: 'count' here tracks number of valid numeric values for avg calculation
                }

                // Actually, let's simplify. state.count tracks total events in group? 
                // Or total valid values?
                // Let's say state.count is total events that matched.

                state.sum += value;
                state.min = Math.min(state.min, value);
                state.max = Math.max(state.max, value);
            }
        }

        // Return aggregated result when window closes?
        // Real stream processing usually emits on window close.
        // Here we are just updating state.
        // The prompt says "Return aggregated result when window closes (Simplified - actual implementation would track window boundaries)".
        // For this MVP, we might not emit immediately.
        // But to make it useful, maybe we emit an "update" or check if window is closed?

        // Let's return null for now as per prompt, and maybe have a mechanism to emit later.
        // Or, we can emit the CURRENT state as an "intermediate result" if needed.
        return null;
    }

    // Method to force emit closed windows?
    // For now, following prompt structure.

    private getWindowKey(timestamp: number): string {
        const windowSize = this.config.window.size;
        // Tumbling window logic
        const windowStart = Math.floor(timestamp / windowSize) * windowSize;
        return `${windowStart}`;
    }

    private getGroupKey(event: Event): string {
        const parts = this.config.groupBy.map((field) =>
            this.extractValue(event, field)
        );
        return parts.join(':');
    }

    private extractValue(event: Event, path: string): any {
        const paths = path.split('.');
        let current: any = event.data;

        for (const p of paths) {
            if (current && p in current) {
                current = current[p];
            } else {
                return undefined;
            }
        }

        return current;
    }

    private cleanupOldWindows(): void {
        const now = Date.now();
        const retention = this.config.window.size * 2;

        for (const [key, _] of this.windows.entries()) {
            const windowTime = parseInt(key);
            if (now - windowTime > retention) {
                this.windows.delete(key);
            }
        }
    }
}
