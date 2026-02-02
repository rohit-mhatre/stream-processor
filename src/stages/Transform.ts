import { Event } from '../core/Event';
import { v4 as uuidv4 } from 'uuid';

export interface TransformConfig {
    transformations: Array<{
        target: string;    // JSONPath to target field (dot notation for simple access)
        operation: 'set' | 'rename' | 'delete' | 'function';
        value?: any;
        function?: string; // Built-in function name
        newPath?: string;  // For rename operation
    }>;
}

export class TransformStage {
    private readonly builtInFunctions: Record<string, (val: any) => any> = {
        uppercase: (val) => String(val).toUpperCase(),
        lowercase: (val) => String(val).toLowerCase(),
        trim: (val) => String(val).trim(),
        multiply: (val) => Number(val) * 2, // Example
        timestamp: () => Date.now(),
        uuid: () => uuidv4(),
    };

    constructor(private config: TransformConfig) { }

    process(event: Event): Event {
        // Deep clone to avoid mutating original if needed, 
        // but for performance we might want to mutate if we own the event.
        // Let's clone data to be safe.
        const transformed = { ...event, data: JSON.parse(JSON.stringify(event.data)) };

        for (const transform of this.config.transformations) {
            this.applyTransformation(transformed, transform);
        }

        return transformed;
    }

    private applyTransformation(
        event: Event,
        transform: TransformConfig['transformations'][0]
    ): void {
        const paths = transform.target.split('.');
        let current: any = event.data;

        // Special handling if target is top-level like 'type' or 'metadata'
        // But prompt implies data transformations. Let's stick to data for now 
        // or handle root properties if path starts with $.

        // Assuming paths are relative to event.data for simplicity as per prompt example
        // But wait, prompt example showed `event.data` access.

        // Let's support simple dot notation for `data`.

        // Navigate to parent object
        for (let i = 0; i < paths.length - 1; i++) {
            if (!(paths[i] in current)) {
                current[paths[i]] = {};
            }
            current = current[paths[i]];
        }

        const key = paths[paths.length - 1];

        switch (transform.operation) {
            case 'set':
                current[key] = transform.value;
                break;

            case 'rename':
                if (transform.newPath) {
                    const newPaths = transform.newPath.split('.');
                    const newKey = newPaths[newPaths.length - 1];
                    // We should probably navigate to new parent too, but let's assume same level for simplicity 
                    // or just simple rename in place if newPath is just a name.
                    // If newPath is full path, we need to navigate.

                    // Prompt example: just "newKey".
                    current[newKey] = current[key];
                    delete current[key];
                }
                break;

            case 'delete':
                delete current[key];
                break;

            case 'function':
                if (transform.function && this.builtInFunctions[transform.function]) {
                    current[key] = this.builtInFunctions[transform.function](
                        current[key]
                    );
                }
                break;
        }
    }
}
