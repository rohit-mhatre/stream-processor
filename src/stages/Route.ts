import { Event } from '../core/Event';

export interface RouteConfig {
    routes: Array<{
        condition?: {
            path: string;
            operator: 'equals' | 'contains' | 'gt' | 'lt';
            value: any;
        };
        outputs: string[];  // Output destination names
    }>;
    defaultOutputs?: string[];
}

export class RouteStage {
    constructor(private config: RouteConfig) { }

    process(event: Event): Map<string, Event> {
        const routedEvents = new Map<string, Event>();
        let matched = false;

        // Check each route
        for (const route of this.config.routes) {
            const matches = route.condition
                ? this.evaluateCondition(event, route.condition)
                : true;

            if (matches) {
                matched = true;
                for (const output of route.outputs) {
                    routedEvents.set(output, event);
                }
            }
        }

        // Use default if no routes matched
        if (!matched && this.config.defaultOutputs) {
            for (const output of this.config.defaultOutputs) {
                routedEvents.set(output, event);
            }
        }

        return routedEvents;
    }

    private evaluateCondition(
        event: Event,
        condition: NonNullable<RouteConfig['routes'][0]['condition']>
    ): boolean {
        const paths = condition.path.split('.');
        let value: any = event.data;

        for (const p of paths) {
            if (value && p in value) {
                value = value[p];
            } else {
                return false;
            }
        }

        switch (condition.operator) {
            case 'equals':
                return value === condition.value;
            case 'contains':
                return String(value).includes(String(condition.value));
            case 'gt':
                return Number(value) > Number(condition.value);
            case 'lt':
                return Number(value) < Number(condition.value);
            default:
                return false;
        }
    }
}
