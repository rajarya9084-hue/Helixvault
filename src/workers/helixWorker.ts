/// <reference lib="webworker" />
/**
 * Dedicated Web Worker for heavy DNA encoding, error simulation,
 * Reed-Solomon erasure decoding, and Monte Carlo recovery curve sweeps.
 * Keeps the main UI thread responsive even for multi-megabyte files.
 */

import { encodeBytesToDna } from '../core/dnaCodec';
import { runRecoveryCurveSweep, runSimulationAndDecode } from '../core/errorSimulator';
import { computeSha256 } from '../core/sha256';
import { EncodedStrand, RedundancyLevel, SimulationParams } from '../core/types';

type WorkerRequest =
  | {
      id: number;
      type: 'encode';
      bytes: Uint8Array;
      redundancy: RedundancyLevel;
    }
  | {
      id: number;
      type: 'simulate';
      strands: EncodedStrand[];
      originalBytes: Uint8Array;
      originalSha256: string;
      redundancy: RedundancyLevel;
      params: SimulationParams;
    }
  | {
      id: number;
      type: 'sweep';
    };

const ctx: DedicatedWorkerGlobalScope = self as unknown as DedicatedWorkerGlobalScope;

ctx.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;

  try {
    if (msg.type === 'encode') {
      const sha256 = await computeSha256(msg.bytes);
      const result = encodeBytesToDna(msg.bytes, msg.redundancy, (progress, phase) => {
        ctx.postMessage({ id: msg.id, type: 'progress', progress, phase });
      });
      ctx.postMessage({
        id: msg.id,
        type: 'done',
        payload: {
          strands: result.strands,
          stats: result.stats,
          sha256,
        },
      });
      return;
    }

    if (msg.type === 'simulate') {
      const result = await runSimulationAndDecode(
        msg.strands,
        msg.originalBytes,
        msg.originalSha256,
        msg.redundancy,
        msg.params,
        (progress, phase) => {
          ctx.postMessage({ id: msg.id, type: 'progress', progress, phase });
        }
      );
      ctx.postMessage({
        id: msg.id,
        type: 'done',
        payload: result,
      });
      return;
    }

    if (msg.type === 'sweep') {
      const points = runRecoveryCurveSweep((progress, phase) => {
        ctx.postMessage({ id: msg.id, type: 'progress', progress, phase });
      });
      ctx.postMessage({
        id: msg.id,
        type: 'done',
        payload: points,
      });
    }
  } catch (err) {
    ctx.postMessage({
      id: msg.id,
      type: 'error',
      error: err instanceof Error ? err.message : 'Worker processing failed.',
    });
  }
};
