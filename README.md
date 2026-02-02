# Real-Time Stream Processing Engine

A lightweight, dependency-free processing framework for real-time data streams in Node.js. Optimized for high throughput and low latency, it provides a flexible pipeline architecture for filtering, transforming, and aggregating event streams without the operational overhead of heavy Java-based solutions like Apache Flink.

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![TypeScript](https://img.shields.io/badge/language-TypeScript-blue)
![Node.js](https://img.shields.io/badge/runtime-Node.js-green)

## Features

-   **High Performance**: Processes **50,000+ events/second** on a single thread with **0.09ms** average latency.
-   **Intelligent Backpressure**: Configurable strategies (Drop Oldest, Drop Newest, Block) to handle traffic spikes.
-   **Advanced Windowing**: Native support for Tumbling, Sliding, and Session windows.
-   **Dynamic Pipelines**: JSON-configurable processing stages (Filter, Transform, Aggregate, Route).
-   **Zero External Dependencies**: Built from scratch to minimize bundle size and maximize control.
-   **Type-Safe**: Full TypeScript support with strict typing for events and configurations.

## Tech Stack

-   **Language**: TypeScript 5.x (Strict Mode)
-   **Runtime**: Node.js 18+
-   **Testing**: Jest
-   **Architecture**: Event-Driven, Pipeline Pattern

## Architecture

The engine is built around a modular **Pipeline** architecture:

1.  **Ingestion**: Events are pushed into an intelligent `MessageQueue`.
2.  **Filter Stage**: JSONPath-based rules to include/exclude events.
3.  **Transform Stage**: Modifies event data using built-in functions or custom logic.
4.  **Aggregate Stage**: Groups events by time windows (Tumbling/Sliding/Session) and calculates metrics.
5.  **Route Stage**: Directs processed events to different outputs based on conditions.

## Performance Benchmarks

Benchmarked on Apple M-series hardware:

| Metric | Result | Notes |
| :--- | :--- | :--- |
| **Throughput** | **50,000 events/sec** | Single-threaded, simple filter+transform |
| **Latency** | **0.09 ms** | Average processing time per event |
| **Memory Efficiency** | **89 MB** | Buffering 70,000+ events |

## Installation

```bash
git clone https://github.com/rohit-mhatre/stream-processor.git
cd stream-processor
npm install
```

## Usage

### 1. Define a Pipeline
Create a `pipeline.json` configuration:

```json
{
  "stages": [
    {
      "type": "filter",
      "config": {
        "conditions": [
          { "path": "$.type", "operator": "equals", "value": "transaction" }
        ],
        "action": "include"
      }
    },
    {
      "type": "aggregate",
      "config": {
        "window": { "type": "tumbling", "size": 5000 },
        "groupBy": ["$.userId"],
        "aggregations": [
          { "field": "$.amount", "function": "sum", "outputField": "totalSpent" }
        ]
      }
    }
  ]
}
```

### 2. Run the Processor

```typescript
import { Pipeline } from './src/core/Pipeline';
import config from './pipeline.json';

const pipeline = new Pipeline(config);

pipeline.start();

// Ingest events
pipeline.ingest({
  id: 'evt_1',
  type: 'transaction',
  timestamp: Date.now(),
  data: { userId: 'user_123', amount: 50.00 }
});
```

## Testing

Run strict unit and integration tests:

```bash
npm test
```

## License

MIT
