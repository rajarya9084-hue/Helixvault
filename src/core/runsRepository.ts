/**
 * Cloud Run History Repository (Supabase `public.runs`)
 * ---------------------------------------------------------------------------
 * Handles reading, inserting, deleting, and migrating HelixVault run history
 * against the RLS-protected `public.runs` table.
 *
 * Schema expected in Supabase:
 *   id          uuid (default gen_random_uuid())
 *   user_id     uuid (default auth.uid())
 *   file_name   text
 *   file_size   bigint
 *   file_type   text
 *   settings    jsonb
 *   result      jsonb
 *   status      text  ('recovered' | 'partial' | 'failed')
 *   created_at  timestamptz
 */

import { supabase } from '../lib/supabase';
import { HistoryRecord, RecoveryStatus, RedundancyLevel, SimulationParams } from './types';

export type CloudRunStatus = 'recovered' | 'partial' | 'failed';

interface DbRunRow {
  id: string;
  user_id?: string;
  file_name: string;
  file_size: number | string;
  file_type: string | null;
  settings: Record<string, unknown> | null;
  result: Record<string, unknown> | null;
  status: string;
  created_at: string;
}

export interface RunRepositoryResult<T> {
  data?: T;
  error?: string;
  offline?: boolean;
}

export function mapRecoveryToDbStatus(status?: RecoveryStatus): CloudRunStatus {
  if (status === 'partial') return 'partial';
  if (status === 'failed') return 'failed';
  return 'recovered';
}

function mapDbToRecoveryStatus(status: string): RecoveryStatus {
  if (status === 'partial') return 'partial';
  if (status === 'failed') return 'failed';
  return 'perfect';
}

function isNetworkFailure(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  const msg = err instanceof Error ? err.message : String(err);
  return /failed to fetch|networkerror|network request failed|load failed|timeout/i.test(msg);
}

function toDbPayload(record: HistoryRecord) {
  const settings: Record<string, unknown> = {
    redundancy: record.redundancy,
    sampleKind: record.sampleKind ?? null,
    simulationParams: record.simulation?.params ?? null,
  };

  const result: Record<string, unknown> = {
    totalStrands: record.totalStrands,
    totalBases: record.totalBases,
    gcPercent: record.gcPercent,
    longestHomopolymer: record.longestHomopolymer,
    originalSha256: record.originalSha256,
    sha256Match: record.simulation?.sha256Match ?? null,
    byteAccuracyPercent: record.simulation?.byteAccuracyPercent ?? null,
    strandsRecoveredByEcc: record.simulation?.strandsRecoveredByEcc ?? null,
    strandsUnrecoverable: record.simulation?.strandsUnrecoverable ?? null,
    // Keep inlineBase64 only for tiny files (<16 KB) so Re-open restores exact bytes from cloud
    inlineBase64: record.inlineBase64 ?? null,
  };

  return {
    file_name: record.fileName,
    file_size: Math.max(0, Math.round(record.fileSize)),
    file_type: record.fileType || 'application/octet-stream',
    settings,
    result,
    status: mapRecoveryToDbStatus(record.simulation?.status),
    created_at: record.createdAt || new Date().toISOString(),
  };
}

function fromDbRow(row: DbRunRow): HistoryRecord {
  const settings = (row.settings ?? {}) as Record<string, unknown>;
  const result = (row.result ?? {}) as Record<string, unknown>;

  const rawRedundancy = settings.redundancy;
  const redundancy: RedundancyLevel =
    rawRedundancy === 'low' || rawRedundancy === 'high' ? rawRedundancy : 'medium';

  const rawSample = settings.sampleKind;
  const sampleKind =
    rawSample === 'demo-text' || rawSample === 'demo-image' ? rawSample : undefined;

  const rawSimParams = settings.simulationParams as SimulationParams | null | undefined;
  const recoveryStatus = mapDbToRecoveryStatus(row.status);

  const hasSimulation = Boolean(rawSimParams || result.byteAccuracyPercent !== null);

  return {
    id: row.id,
    fileName: row.file_name,
    fileType: row.file_type || 'application/octet-stream',
    fileSize: Number(row.file_size) || 0,
    createdAt: row.created_at,
    redundancy,
    totalStrands: Number(result.totalStrands) || 0,
    totalBases: Number(result.totalBases) || 0,
    gcPercent: Number(result.gcPercent) || 0,
    longestHomopolymer: Number(result.longestHomopolymer) || 0,
    originalSha256: typeof result.originalSha256 === 'string' ? result.originalSha256 : '',
    sampleKind,
    inlineBase64: typeof result.inlineBase64 === 'string' ? result.inlineBase64 : undefined,
    simulation: hasSimulation
      ? {
          params: rawSimParams ?? {
            substitutionRate: 0,
            indelRate: 0,
            strandLossRate: 0,
            storageYears: 0,
          },
          status: recoveryStatus,
          sha256Match: Boolean(result.sha256Match),
          byteAccuracyPercent: Number(result.byteAccuracyPercent) || 0,
          strandsRecoveredByEcc: Number(result.strandsRecoveredByEcc) || 0,
          strandsUnrecoverable: Number(result.strandsUnrecoverable) || 0,
        }
      : undefined,
  };
}

export async function fetchCloudRuns(): Promise<RunRepositoryResult<HistoryRecord[]>> {
  if (!supabase) {
    return { error: 'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.' };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { offline: true, error: 'You appear to be offline. Showing local history instead.' };
  }

  try {
    const { data, error } = await supabase
      .from('runs')
      .select('id, file_name, file_size, file_type, settings, result, status, created_at')
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) {
      return {
        error: `Could not load cloud history: ${error.message}`,
        offline: isNetworkFailure(error),
      };
    }

    const rows = (data ?? []) as DbRunRow[];
    return { data: rows.map(fromDbRow) };
  } catch (err) {
    return {
      error: isNetworkFailure(err)
        ? 'Supabase is unreachable right now. Showing local history instead.'
        : err instanceof Error
          ? err.message
          : 'Failed to load runs from Supabase.',
      offline: isNetworkFailure(err),
    };
  }
}

export async function insertCloudRun(record: HistoryRecord): Promise<RunRepositoryResult<HistoryRecord>> {
  if (!supabase) {
    return { error: 'Supabase is not configured.' };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { offline: true, error: 'Offline: run saved to localStorage instead.' };
  }

  try {
    const payload = toDbPayload(record);
    const { data, error } = await supabase
      .from('runs')
      .insert(payload)
      .select('id, file_name, file_size, file_type, settings, result, status, created_at')
      .single();

    if (error) {
      return {
        error: `Could not save run to cloud: ${error.message}`,
        offline: isNetworkFailure(error),
      };
    }

    return { data: fromDbRow(data as DbRunRow) };
  } catch (err) {
    return {
      error: isNetworkFailure(err)
        ? 'Supabase is unreachable. Run saved to localStorage instead.'
        : err instanceof Error
          ? err.message
          : 'Failed to save run to Supabase.',
      offline: isNetworkFailure(err),
    };
  }
}

export async function deleteCloudRun(id: string): Promise<RunRepositoryResult<boolean>> {
  if (!supabase) {
    return { error: 'Supabase is not configured.' };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { offline: true, error: 'Offline: cannot delete cloud run right now.' };
  }

  try {
    const { error } = await supabase.from('runs').delete().eq('id', id);
    if (error) {
      return { error: `Could not delete run: ${error.message}`, offline: isNetworkFailure(error) };
    }
    return { data: true };
  } catch (err) {
    return {
      error: isNetworkFailure(err)
        ? 'Supabase is unreachable. Please retry when back online.'
        : err instanceof Error
          ? err.message
          : 'Failed to delete run from Supabase.',
      offline: isNetworkFailure(err),
    };
  }
}

export async function clearAllCloudRuns(userId: string): Promise<RunRepositoryResult<boolean>> {
  if (!supabase) {
    return { error: 'Supabase is not configured.' };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { offline: true, error: 'Offline: cannot clear cloud history right now.' };
  }

  try {
    const { error } = await supabase.from('runs').delete().eq('user_id', userId);
    if (error) {
      return { error: `Could not clear cloud history: ${error.message}`, offline: isNetworkFailure(error) };
    }
    return { data: true };
  } catch (err) {
    return {
      error: isNetworkFailure(err)
        ? 'Supabase is unreachable right now.'
        : err instanceof Error
          ? err.message
          : 'Failed to clear cloud history.',
      offline: isNetworkFailure(err),
    };
  }
}

export async function importLocalRunsToCloud(
  records: HistoryRecord[]
): Promise<RunRepositoryResult<HistoryRecord[]>> {
  if (!supabase) {
    return { error: 'Supabase is not configured.' };
  }
  if (records.length === 0) {
    return { data: [] };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { offline: true, error: 'Offline: reconnect to import local runs to Supabase.' };
  }

  try {
    const payloads = records.map(toDbPayload);
    const { data, error } = await supabase
      .from('runs')
      .insert(payloads)
      .select('id, file_name, file_size, file_type, settings, result, status, created_at');

    if (error) {
      return { error: `Import failed: ${error.message}`, offline: isNetworkFailure(error) };
    }

    const rows = ((data ?? []) as DbRunRow[]).map(fromDbRow);
    return { data: rows };
  } catch (err) {
    return {
      error: isNetworkFailure(err)
        ? 'Supabase is unreachable. Local runs were kept safely in localStorage.'
        : err instanceof Error
          ? err.message
          : 'Failed to import local runs.',
      offline: isNetworkFailure(err),
    };
  }
}
