import fs from 'fs/promises';
import path from 'path';
import { Event } from './Event';

export class WAL {
    private logPath: string;
    private fileHandle: fs.FileHandle | null = null;
    private buffer: string[] = [];
    private flushInterval: NodeJS.Timeout | null = null;
    private isFlushing = false;

    constructor(logDir: string) {
        this.logPath = path.join(logDir, 'wal.log');
        this.ensureLogDir(logDir);
    }

    private async ensureLogDir(dir: string) {
        try {
            await fs.access(dir);
        } catch {
            await fs.mkdir(dir, { recursive: true });
        }
    }

    async start(): Promise<void> {
        this.fileHandle = await fs.open(this.logPath, 'a+');

        // Flush buffer every 100ms
        this.flushInterval = setInterval(() => this.flush(), 100);
    }

    async stop(): Promise<void> {
        if (this.flushInterval) {
            clearInterval(this.flushInterval);
        }
        await this.flush();
        if (this.fileHandle) {
            await this.fileHandle.close();
            this.fileHandle = null;
        }
    }

    async write(event: Event): Promise<void> {
        const line = JSON.stringify(event) + '\n';
        this.buffer.push(line);

        // Force flush if buffer gets too large
        if (this.buffer.length >= 1000) {
            await this.flush();
        }
    }

    private async flush(): Promise<void> {
        if (this.isFlushing || this.buffer.length === 0 || !this.fileHandle) return;

        this.isFlushing = true;
        const data = this.buffer.join('');
        this.buffer = [];

        try {
            await this.fileHandle.appendFile(data);
            // fsync to ensure data is on disk
            await this.fileHandle.sync();
        } catch (error) {
            console.error('WAL flush error:', error);
            // Put data back in buffer? Or DLQ? For now, log error.
        } finally {
            this.isFlushing = false;
        }
    }

    async replay(callback: (event: Event) => Promise<void>): Promise<void> {
        try {
            const content = await fs.readFile(this.logPath, 'utf-8');
            const lines = content.split('\n');

            for (const line of lines) {
                if (!line.trim()) continue;
                try {
                    const event = JSON.parse(line);
                    await callback(event);
                } catch (e) {
                    console.error('Error parsing WAL line:', e);
                }
            }
        } catch (error) {
            if ((error as any).code !== 'ENOENT') {
                throw error;
            }
        }
    }

    async clear(): Promise<void> {
        await this.stop();
        await fs.unlink(this.logPath).catch(() => { });
        await this.start();
    }
}
