/**
 * Web Worker entry for exact t-SNE. Loaded only by createBrowserTsneWorker()
 * via `new Worker(new URL('./tsne.worker.ts', import.meta.url))`, so webpack
 * emits it as its own chunk. All logic lives in tsneProtocol.ts (tested there).
 */
import { handleTsneMessage } from './tsneProtocol';
import type { TsneOutbound } from './tsneProtocol';

interface WorkerScope {
  onmessage: ((event: MessageEvent) => void) | null;
  postMessage: (message: TsneOutbound) => void;
}

const scope = self as unknown as WorkerScope;

scope.onmessage = (event: MessageEvent) => {
  handleTsneMessage(event.data, (reply) => scope.postMessage(reply));
};

export {};
