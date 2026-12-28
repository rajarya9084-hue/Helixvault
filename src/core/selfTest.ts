/**
 * Unit-test-style round-trip self checks for HelixVault's encoder, decoder,
 * homopolymer/GC constraints, Reed-Solomon erasure recovery, and SHA-256.
 * Runs automatically on app startup in development mode and can be re-run
 * from the History & About page at any time.
 */

import { encodeBytesToDna } from './dnaCodec';
import { runSimulationAndDecode } from './errorSimulator';
import { computeSha256, sha256Fallback } from './sha256';
import { SelfTestCheck, SelfTestReport } from './types';

function assert(cond: boolean, message: string): void {
  if (!cond) throw new Error(message);
}

export async function runSelfTests(): Promise<SelfTestReport> {
  const suiteStart = performance.now();
  const checks: SelfTestCheck[] = [];

  async function runCheck(name: string, fn: () => Promise<string>): Promise<void> {
    const t0 = performance.now();
    try {
      const detail = await fn();
      checks.push({ name, passed: true, detail, durationMs: performance.now() - t0 });
    } catch (err) {
      checks.push({
        name,
        passed: false,
        detail: err instanceof Error ? err.message : String(err),
        durationMs: performance.now() - t0,
      });
    }
  }

  // 1. Clean text round-trip with zero error
  await runCheck('Exact UTF-8 text round-trip', async () => {
    const sample = new TextEncoder().encode('HelixVault DNA Storage Round-Trip Self Test 2026! 🧬');
    const hash = await computeSha256(sample);
    const enc = encodeBytesToDna(sample, 'medium');
    const sim = await runSimulationAndDecode(
      enc.strands,
      sample,
      hash,
      'medium',
      { substitutionRate: 0, indelRate: 0, strandLossRate: 0, storageYears: 0 },
      undefined,
      42
    );
    assert(sim.sha256Match, 'SHA-256 mismatch on noiseless round-trip');
    assert(sim.status === 'perfect', `Expected perfect, got ${sim.status}`);
    return `${enc.strands.length} strands decoded with matching SHA-256`;
  });

  // 2. GC content & homopolymer constraints check
  await runCheck('GC balance (40%–60%) & homopolymer <= 3', async () => {
    // Deliberately hostile all-zero input (worst case for naive 2-bit mapping)
    const hostile = new Uint8Array(1024);
    const enc = encodeBytesToDna(hostile, 'low');
    assert(enc.stats.gcPercent >= 40 && enc.stats.gcPercent <= 60, `GC out of range: ${enc.stats.gcPercent.toFixed(1)}%`);
    assert(enc.stats.longestHomopolymer <= 3, `Homopolymer too long: ${enc.stats.longestHomopolymer}`);
    return `All-zero 1 KB → GC ${enc.stats.gcPercent.toFixed(1)}%, max run ${enc.stats.longestHomopolymer}`;
  });

  // 3. Reed-Solomon erasure recovery (15% loss under High 50% parity)
  await runCheck('Reed-Solomon recovery under strand loss', async () => {
    const data = new Uint8Array(512);
    for (let i = 0; i < data.length; i++) data[i] = (i * 53 + 7) & 0xff;
    const hash = await computeSha256(data);
    const enc = encodeBytesToDna(data, 'high');
    const sim = await runSimulationAndDecode(
      enc.strands,
      data,
      hash,
      'high',
      { substitutionRate: 0.005, indelRate: 0, strandLossRate: 0.15, storageYears: 50 },
      undefined,
      12345
    );
    assert(sim.sha256Match, `Expected full RS recovery, accuracy was ${sim.byteAccuracyPercent.toFixed(1)}%`);
    return `Recovered ${sim.strandsRecoveredByEcc} lost/damaged strands byte-for-byte`;
  });

  // 4. 100% strand loss edge case
  await runCheck('Graceful failure at 100% strand loss', async () => {
    const data = new TextEncoder().encode('Edge case total loss test');
    const hash = await computeSha256(data);
    const enc = encodeBytesToDna(data, 'low');
    const sim = await runSimulationAndDecode(
      enc.strands,
      data,
      hash,
      'low',
      { substitutionRate: 0, indelRate: 0, strandLossRate: 1.0, storageYears: 0 },
      undefined,
      7
    );
    assert(sim.status === 'failed', `Expected failed status, got ${sim.status}`);
    assert(!sim.sha256Match, 'SHA-256 should not match at 100% loss');
    return 'Cleanly returned Failed state (0% recovery)';
  });

  // 5. Web Crypto vs pure-JS SHA-256 agreement
  await runCheck('SHA-256 fallback agreement', async () => {
    const payload = new TextEncoder().encode('abc-dna-checksum-check-123');
    const a = await computeSha256(payload);
    const b = sha256Fallback(payload);
    assert(a === b, `Crypto (${a.slice(0, 8)}) != Fallback (${b.slice(0, 8)})`);
    return `Digest verified: ${a.slice(0, 12)}…`;
  });

  return {
    allPassed: checks.every((c) => c.passed),
    checks,
    totalDurationMs: performance.now() - suiteStart,
  };
}
