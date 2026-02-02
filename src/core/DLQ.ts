import fs from 'fs/promises';
import path from 'path';
import { Event } from './Event';

export class DLQ {
    private logPath: string;

    constructor(logDir: string) {
        this.logPath = path.join(logDir, 'dlq.log');
        this.ensureLogDir(logDir);
    }

    private async ensureLogDir(dir: string) {
        try {
            await fs.access(dir);
        } catch {
            await fs.mkdir(dir, { recursive: true });
        }
    }

    async push(event: Event, error: Error): Promise<void> {
        const entry = {
            timestamp: Date.now(),
            event,
            error: error.message,
            stack: error.stack,
        };

        const line = JSON.stringify(entry) + '\n';

        try {
            await fs.appendFile(this.logPath, line);
        } catch (e) {
            console.error('Failed to write to DLQ:', e);
        }
    }

    async replay(callback: (event: Event) => Promise<void>): Promise<void> {
        try {
            const content = await fs.readFile(this.logPath, 'utf-8');
            const lines = content.split('\n');

            for (const line of lines) {
                if (!line.trim()) continue;
                try {
                    const entry = JSON.parse(line);
                    await callback(entry.event);
                } catch (e) {
                    console.error('Error parsing DLQ line:', e);
                }
            }
        } catch (error) {
            if ((error as any).code !== 'ENOENT') {
                throw error;
            }
        }
    }

    async clear(): Promise<void> {
        await fs.unlink(this.logPath).catch(() => { });
    }
}
