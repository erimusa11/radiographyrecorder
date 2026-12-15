import { useEffect, useRef, useState } from 'react';

import { useRecords } from '@/context/RecordsContext';
import type { PatientRecord } from '@/types/record';
import { dataErrorMessage } from '@/utils/dataErrors';

/** Records are read again when the page comes back to the front only if they could have changed in the meantime. */
const FRESH_FOR_MS = 30_000;

export interface RecordRange {
  /** Names the range, so data for another range is never shown by mistake. */
  key: string;
  startMs: number;
  endMs: number;
}

export interface RangeRecords {
  /** The records of the asked range, or null until they have arrived. */
  records: PatientRecord[] | null;
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
  /** True while a pull-to-refresh read is running (a quiet re-read when the page comes back shows no spinner). */
  refreshing: boolean;
  /** Reads them again now (pull to refresh, "Provo përsëri"). */
  reload: () => void;
}

/**
 * Reads the records of one period for a report. It waits until the page is shown for the first time (so the app never
 * reads a whole year nobody asked to see), keeps what it has while it reads again, and reads again only when a record
 * was saved or deleted, or the data is older than half a minute.
 */
export function useRangeRecords(range: RecordRange | null, active: boolean): RangeRecords {
  const { loadRange, records: latest } = useRecords();
  const [data, setData] = useState<{ key: string; records: PatientRecord[] } | null>(null);
  const [status, setStatus] = useState<RangeRecords['status']>('idle');
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const last = useRef<{ key: string; at: number; latest: unknown; nonce: number } | null>(null);

  const key = range?.key ?? null;
  const startMs = range?.startMs ?? 0;
  const endMs = range?.endMs ?? 0;

  useEffect(() => {
    if (!active || key === null) return;
    const previous = last.current;
    if (previous && previous.key === key && previous.nonce === nonce && previous.latest === latest && Date.now() - previous.at < FRESH_FOR_MS) return;

    let cancelled = false;
    async function load(rangeKey: string) {
      setStatus('loading');
      try {
        const records = await loadRange(startMs, endMs);
        if (cancelled) return;
        last.current = { key: rangeKey, at: Date.now(), latest, nonce };
        setData({ key: rangeKey, records });
        setError(null);
        setStatus('ready');
        setRefreshing(false);
      } catch (e) {
        if (cancelled) return;
        setError(dataErrorMessage(e, 'load'));
        setStatus('error');
        setRefreshing(false);
      }
    }
    void load(key);
    return () => {
      cancelled = true;
    };
  }, [active, key, startMs, endMs, nonce, latest, loadRange]);

  const reload = () => {
    setRefreshing(true);
    setNonce((n) => n + 1);
  };
  const mine = data !== null && data.key === key ? data.records : null;
  return { records: mine, status: key === null ? 'idle' : status, error, refreshing, reload };
}
