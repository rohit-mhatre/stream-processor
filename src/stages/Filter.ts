import { Event } from '../core/Event';
import { JSONPath } from 'jsonpath-plus';

export enum FilterAction {
    INCLUDE = 'include',
    EXCLUDE = 'exclude',
}

export interface FilterConfig {
    conditions: Array<{
        path: string;      // JSONPath expression
        operator: 'equals' | 'contains' | 'gt' | 'lt' | 'regex';
        value: any;
    }>;
    action: FilterAction;
    matchAll?: boolean; // AND vs OR logic
}

export class FilterStage {
    constructor(private config: FilterConfig) { }

    process(event: Event): Event | null {
        const matches = this.config.conditions.map((condition) =>
            this.evaluateCondition(event, condition)
        );

        const result = this.config.matchAll
            ? matches.every((m) => m)  // AND
            : matches.some((m) => m);  // OR

        // Apply action
        if (this.config.action === FilterAction.INCLUDE) {
            return result ? event : null;
        } else {
            return result ? null : event;
        }
    }

    private evaluateCondition(
        event: Event,
        condition: FilterConfig['conditions'][0]
    ): boolean {
        const values = JSONPath({ path: condition.path, json: event });

        if (!values || values.length === 0) {
            return false;
        }

        const value = values[0];

        switch (condition.operator) {
            case 'equals':
                return value === condition.value;

            case 'contains':
                return String(value).includes(String(condition.value));

            case 'gt':
                return Number(value) > Number(condition.value);

            case 'lt':
                return Number(value) < Number(condition.value);

            case 'regex':
                return new RegExp(condition.value).test(String(value));

            default:
                return false;
        }
    }
}
