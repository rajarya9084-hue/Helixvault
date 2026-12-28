/**
 * Promise-based client for the HelixVault Web Worker with seamless
 * main-thread fallback if Web Workers are unsupported or blocked.
 */

import { encodeBytesToDna } from './dnaCodec';
import { runRecoveryCurveSweep, runSimulationAndDecode } from './errorSimulator';
import { computeSha256 } from './sha256';
import {
  EncodedStrand,
  EncodingStats,
  RecoveryCurvePoint,
  RedundancyLevel,
  SimulationParams,
  SimulationResult,
} from './types';

type ProgressCb = (progress: number, phase: string) => void;

interface PendingJob {
  resolve: (value: unknown) => void;
  reject: (reason?: unknown) => void;
  onProgress?: ProgressCb;
}

class HelixWorkerClient {
  private worker: Worker | null = null;
  private workerFailed = false;
  private nextId = 1;
  private pending = new Map<number, PendingJob>();

  private getWorker(): Worker | null {
    if (this.workerFailed) return null;
    if (typeof Worker === 'undefined') {
      this.workerFailed = true;
      return null;
    }
    if (!this.worker) {
      try {
        this.worker = new Worker(new URL('../workers/helixWorker.ts', import.meta.url), {
          type: 'module',
        });
        this.worker.onmessage = (e: MessageEvent) => {
          const msg = e.data;
          const job = this.pending.get(msg.id);
          if (!job) return;
          if (msg.type === 'progress') {
            job.onProgress?.(msg.progress, msg.phase);
          } else if (msg.type === 'done') {
            this.pending.delete(msg.id);
            job.resolve(msg.payload);
          } else if (msg.type === 'error') {
            this.pending.delete(msg.id);
            job.reject(new Error(msg.error));
          }
        };
        this.worker.onerror = () => {
          this.workerFailed = true;
          this.pending.forEach((job) => job.reject(new Error('Web Worker failed to initialize.')));
          this.pending.clear();
          this.worker?.terminate();
          this.worker = null;
        };
      } catch {
        this.workerFailed = true;
        return null;
      }
    }
    return this.worker;
  }

  private runJob<T>(message: Record<string, unknown>, onProgress?: ProgressCb): Promise<T> {
    const worker = this.getWorker();
    if (!worker) {
      return Promise.reject(new Error('WORKER_UNAVAILABLE'));
    }
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, {
        resolve: resolve as (v: unknown) => void,
        reject,
        onProgress,
      });
      worker.postMessage({ ...message, id });
    });
  }

  async encode(
    bytes: Uint8Array,
    redundancy: RedundancyLevel,
    onProgress?: ProgressCb
  ): Promise<{ strands: EncodedStrand[]; stats: EncodingStats; sha256: string }> {
    try {
      return await this.runJob({ type: 'encode', bytes, redundancy }, onProgress);
    } catch {
      const sha256 = await computeSha256(bytes);
      const res = encodeBytesToDna(bytes, redundancy, onProgress);
      return { strands: res.strands, stats: res.stats, sha256 };
    }
  }

  async simulate(
    strands: EncodedStrand[],
    originalBytes: Uint8Array,
    originalSha256: string,
    redundancy: RedundancyLevel,
    params: SimulationParams,
    onProgress?: ProgressCb
  ): Promise<SimulationResult> {
    try {
      return await this.runJob(
        { type: 'simulate', strands, originalBytes, originalSha256, redundancy, params },
        onProgress
      );
    } catch {
      return runSimulationAndDecode(
        strands,
        originalBytes,
        originalSha256,
        redundancy,
        params,
        onProgress
      );
    }
  }

  async sweep(onProgress?: ProgressCb): Promise<RecoveryCurvePoint[]> {
    try {
      return await this.runJob({ type: 'sweep' }, onProgress);
    } catch {
      return runRecoveryCurveSweep(onProgress);
    }
  }
}

export const helixWorker = new HelixWorkerClient();
