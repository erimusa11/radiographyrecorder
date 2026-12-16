import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { useAuth } from '@/context/AuthContext';
import * as recordStore from '@/lib/records';
import * as store from '@/lib/stock';
import * as moves from '@/lib/stockMoves';
import type { PatientRecord } from '@/types/record';
import type { BuyFields, BuyItem, StockFields, StockItem } from '@/types/stock';
import type { AppUser } from '@/types/user';
import { dataErrorMessage } from '@/utils/dataErrors';
import { matchFilm } from '@/utils/filmStock';
import { MAX_QUANTITY, sortBuy, sortStock } from '@/utils/stock';
import { type CatchUpPlan, planCatchUp } from '@/utils/stockMoves';
import { noticeForFailure, noticeForMatch, noticeForPlan, type StockNotice } from '@/utils/stockNotice';
import { cleanText, makeId, sameText } from '@/utils/text';

type Status = 'idle' | 'loading' | 'ready' | 'error';

const DAY = 86_400_000;
/** The old records offered for taking out of the stock reach back this far at most (and never before the product was added). */
const CATCH_UP_DAYS = 180;

/** The old records looked at for the catch-up, and which of them already have an entry in the ledger. */
interface CatchUpSource {
  records: PatientRecord[];
  settled: Set<string>;
  /** The earliest time a record could have been entered for it to matter. */
  since: number;
}

/** The old records to take out of the stock, and from when they are counted (the product's date, or 180 days back at most). */
export interface CatchUp extends CatchUpPlan {
  since: number;
}

export interface CatchUpResult {
  /** Records whose films were taken out of the stock. */
  records: number;
  /** Sheets taken in all. */
  films: number;
  /** True when it stopped before the end (no connection, for example); what was done stays done. */
  error: unknown | null;
}

export interface SaveStockInput {
  fields: StockFields;
  /** Present when an existing product is being changed. */
  existing?: StockItem;
  /** For a new product: the id made when the form opened (kept on retries, so a retry never makes a second product). */
  draftId?: string;
}

interface StockContextValue {
  /** The products, A to Z. */
  stock: StockItem[];
  /** The "Lista për t'u blerë": still to buy first, bought ones after. */
  buy: BuyItem[];
  status: Status;
  /** True once the lists have been loaded at least once (so a refresh does not hide them). */
  loaded: boolean;
  /** True once the products are known (the record form reads them too, without waiting for the Stoku tab). */
  productsKnown: boolean;
  /** Reads the products again, for the note under "Lloji i filmit" on the record form. Never fails. */
  prepare: () => void;
  error: string | null;
  /** Starts loading the lists the first time the Stock tab opens; later calls do nothing. */
  load: () => void;
  refresh: () => void;
  saveItem: (input: SaveStockInput) => Promise<StockItem>;
  /** The "+" and "−" buttons. The screen changes at once; the saving happens behind it. */
  adjust: (id: string, delta: number) => Promise<void>;
  /**
   * Takes the film of a record out of the stock (and puts back what the record took before, when its film was changed).
   * Never fails: the answer says what happened, or null when there is nothing to say. With `onlyIfCounted` an old record whose
   * films were never taken out is left alone.
   */
  syncRecord: (record: PatientRecord, options?: { onlyIfCounted?: boolean }) => Promise<StockNotice | null>;
  /** Puts back what a record took, before the record is deleted. Throws when that fails, so that the record is not deleted. */
  releaseRecord: (recordId: string) => Promise<StockNotice | null>;
  /** Records saved before this was automatic that still have to be taken out of the stock; null when there are none. */
  catchUp: CatchUp | null;
  /** Takes them out, one product at a time. `onProgress` is told how many of the records are done. */
  applyCatchUp: (onProgress?: (done: number, total: number) => void) => Promise<CatchUpResult>;
  /** Leaves them as they are and stops offering them. */
  declineCatchUp: () => Promise<void>;
  removeItem: (id: string) => Promise<void>;
  /** Adds a line to the buy list. Returns `exists` when it is already waiting to be bought. */
  addToBuy: (name: string, quantity?: number, unit?: string) => Promise<'added' | 'exists'>;
  /** Changes the name, amount or unit of a line. */
  saveBuy: (id: string, fields: BuyFields) => Promise<void>;
  toggleBuy: (id: string) => Promise<void>;
  removeBuy: (id: string) => Promise<void>;
  /** Removes every line that has been bought. */
  clearBought: () => Promise<void>;
}

const StockContext = createContext<StockContextValue | null>(null);

/** The records entered since the first product was added (at most `CATCH_UP_DAYS` back), and which of them are already settled. */
async function readCatchUpSource(user: AppUser, products: readonly StockItem[]): Promise<CatchUpSource | null> {
  if (products.length === 0) return null;
  const since = Math.max(Date.now() - CATCH_UP_DAYS * DAY, Math.min(...products.map((item) => item.createdAt)));
  // The ledger is read from a day earlier: its entries are written a moment after the records, and clocks differ a little.
  const [records, settled] = await Promise.all([recordStore.listRecordsEnteredSince(user, since), moves.listMoveIds(user, since - DAY)]);
  return { records, settled, since };
}

export function StockProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [stock, setStock] = useState<StockItem[]>([]);
  const [buy, setBuy] = useState<BuyItem[]>([]);
  const [status, setStatus] = useState<Status>('idle');
  const [loaded, setLoaded] = useState(false);
  const [productsKnown, setProductsKnown] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wanted, setWanted] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [source, setSource] = useState<CatchUpSource | null>(null);
  // The latest lists, readable inside handlers without waiting for a re-render (quick taps follow each other).
  const stockRef = useRef<StockItem[]>(stock);
  const buyRef = useRef<BuyItem[]>(buy);
  const sourceRef = useRef<CatchUpSource | null>(null);
  const knownRef = useRef(false);
  /** For each product, how many "+" / "−" taps are still being saved. */
  const pendingRef = useRef(new Map<string, number>());

  const commitStock = useCallback((next: StockItem[]) => {
    stockRef.current = next;
    setStock(next);
  }, []);
  const commitBuy = useCallback((next: BuyItem[]) => {
    buyRef.current = next;
    setBuy(next);
  }, []);
  const commitSource = useCallback((next: CatchUpSource | null) => {
    sourceRef.current = next;
    setSource(next);
  }, []);
  /** The products as they are now. Known from here on: the record form (and the sync) can rely on them. */
  const commitProducts = useCallback(
    (products: StockItem[]) => {
      commitStock(products);
      knownRef.current = true;
      setProductsKnown(true);
    },
    [commitStock],
  );

  // Load when the Stock tab is first opened, and again on every refresh. Signing out forgets everything.
  useEffect(() => {
    let cancelled = false;
    async function run() {
      if (!user) {
        commitStock([]);
        commitBuy([]);
        commitSource(null);
        knownRef.current = false;
        setProductsKnown(false);
        setLoaded(false);
        setWanted(false);
        setStatus('idle');
        return;
      }
      if (!wanted) return;
      setStatus('loading');
      try {
        const [products, lines] = await Promise.all([store.listStock(user), store.listBuy(user)]);
        if (cancelled) return;
        commitProducts(products);
        commitBuy(lines);
        setError(null);
        setLoaded(true);
        setStatus('ready');
        // Which old records still have to be taken out of the stock. Best effort, in the background: when it cannot be read
        // (no connection, rules not published yet) there is simply no card.
        void readCatchUpSource(user, products).then(
          (found) => {
            if (!cancelled) commitSource(found);
          },
          () => {
            if (!cancelled) commitSource(null);
          },
        );
      } catch (e) {
        if (cancelled) return;
        setError(dataErrorMessage(e, 'load'));
        setStatus('error');
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [user, wanted, reloadKey, commitStock, commitBuy, commitSource, commitProducts]);

  const load = useCallback(() => setWanted(true), []);
  const refresh = useCallback(() => {
    setWanted(true);
    setReloadKey((key) => key + 1);
  }, []);

  const saveItem = useCallback(
    async ({ fields, existing, draftId }: SaveStockInput) => {
      if (!user) throw new Error('signed-out');
      let item: StockItem;
      if (existing) {
        // The quantity is written only when the person changed it in the form. Otherwise it stays as it is in the database:
        // the number the form started with may be older (films taken out on another phone since), and would give them back.
        const quantity = await store.updateStockItem(user, existing.id, fields, fields.quantity !== existing.quantity);
        item = { ...existing, ...fields, quantity, updatedAt: Date.now() };
      } else {
        if (!draftId) throw new Error('missing-draft');
        const now = Date.now();
        item = { id: draftId, ...fields, createdAt: now, updatedAt: now };
        await store.createStockItem(user, item);
      }
      commitStock(sortStock([item, ...stockRef.current.filter((i) => i.id !== item.id)]));
      return item;
    },
    [user, commitStock],
  );

  const adjust = useCallback(
    async (id: string, delta: number) => {
      if (!user) throw new Error('signed-out');
      const current = stockRef.current.find((i) => i.id === id);
      if (!current) return;
      const quantity = Math.min(MAX_QUANTITY, Math.max(0, current.quantity + delta));
      if (quantity === current.quantity) return;
      const applied = quantity - current.quantity;
      const show = (next: (before: number) => number) =>
        commitStock(stockRef.current.map((i) => (i.id === id ? { ...i, quantity: next(i.quantity), updatedAt: Date.now() } : i)));
      // The screen changes at once. The database moves by the same step from what it holds now (which may differ from the screen
      // when another phone took films out meanwhile), and then the screen shows what the database really holds.
      show(() => quantity);
      pendingRef.current.set(id, (pendingRef.current.get(id) ?? 0) + 1);
      try {
        const real = await store.adjustStockQuantity(user, id, applied);
        const left = (pendingRef.current.get(id) ?? 1) - 1;
        pendingRef.current.set(id, left);
        // While more taps are still being saved the screen keeps the number they produce; the last one shows the real number.
        if (left === 0) show(() => real);
      } catch (e) {
        pendingRef.current.set(id, Math.max(0, (pendingRef.current.get(id) ?? 1) - 1));
        // Take back this tap only (others may be on their way).
        show((before) => Math.min(MAX_QUANTITY, Math.max(0, before - applied)));
        throw e;
      }
    },
    [user, commitStock],
  );

  const removeItem = useCallback(
    async (id: string) => {
      if (!user) throw new Error('signed-out');
      await store.deleteStockItem(user, id);
      commitStock(stockRef.current.filter((i) => i.id !== id));
    },
    [user, commitStock],
  );

  /** Changes one line. The screen shows the change at once; if saving fails the line goes back to how it was. */
  const patchBuy = useCallback(
    async (id: string, patch: Partial<BuyFields & { done: boolean }>) => {
      if (!user) throw new Error('signed-out');
      const before = buyRef.current.find((i) => i.id === id);
      if (!before) return;
      commitBuy(sortBuy(buyRef.current.map((i) => (i.id === id ? { ...i, ...patch, updatedAt: Date.now() } : i))));
      try {
        await store.updateBuyItem(user, id, patch);
      } catch (e) {
        commitBuy(sortBuy(buyRef.current.map((i) => (i.id === id ? before : i))));
        throw e;
      }
    },
    [user, commitBuy],
  );

  const addToBuy = useCallback(
    async (rawName: string, quantity = 1, rawUnit = ''): Promise<'added' | 'exists'> => {
      if (!user) throw new Error('signed-out');
      const name = cleanText(rawName);
      if (!name) return 'exists';
      const unit = cleanText(rawUnit);
      const same = buyRef.current.find((i) => sameText(i.name, name));
      if (same) {
        if (!same.done) return 'exists';
        // It was bought before and is needed again: put the same line back in the list, with the new amount.
        await patchBuy(same.id, { quantity, unit, done: false });
        return 'added';
      }
      const now = Date.now();
      const item: BuyItem = { id: makeId(), name, quantity, unit, done: false, createdAt: now, updatedAt: now };
      commitBuy(sortBuy([...buyRef.current, item]));
      try {
        await store.createBuyItem(user, item);
      } catch (e) {
        commitBuy(buyRef.current.filter((i) => i.id !== item.id));
        throw e;
      }
      return 'added';
    },
    [user, commitBuy, patchBuy],
  );

  const saveBuy = useCallback((id: string, fields: BuyFields) => patchBuy(id, fields), [patchBuy]);

  const toggleBuy = useCallback(
    async (id: string) => {
      const item = buyRef.current.find((i) => i.id === id);
      if (item) await patchBuy(id, { done: !item.done });
    },
    [patchBuy],
  );

  const removeBuy = useCallback(
    async (id: string) => {
      if (!user) throw new Error('signed-out');
      await store.deleteBuyItems(user, [id]);
      commitBuy(buyRef.current.filter((i) => i.id !== id));
    },
    [user, commitBuy],
  );

  const clearBought = useCallback(async () => {
    if (!user) throw new Error('signed-out');
    const ids = buyRef.current.filter((i) => i.done).map((i) => i.id);
    await store.deleteBuyItems(user, ids);
    const gone = new Set(ids);
    commitBuy(buyRef.current.filter((i) => !gone.has(i.id)));
  }, [user, commitBuy]);

  // ---------- The stock follows the records ----------

  /** The products, loading them first when the Stoku tab has not been opened yet. */
  const ensureStock = useCallback(async (): Promise<StockItem[]> => {
    if (!user) throw new Error('signed-out');
    if (knownRef.current) return stockRef.current;
    const products = await store.listStock(user);
    commitProducts(products);
    return products;
  }, [user, commitProducts]);

  const prepare = useCallback(() => {
    if (!user) return;
    store.listStock(user).then(commitProducts, () => {});
  }, [user, commitProducts]);

  /** Shows new quantities on screen at once (they were just written by a transaction). */
  const showQuantities = useCallback(
    (changed: ReadonlyMap<string, number>) => {
      if (changed.size === 0) return;
      const now = Date.now();
      commitStock(stockRef.current.map((item) => (changed.has(item.id) ? { ...item, quantity: changed.get(item.id) ?? item.quantity, updatedAt: now } : item)));
    },
    [commitStock],
  );

  /**
   * Keeps the list of old records offered in Stoku up to date with what was just done to a record: it is added (or replaced by
   * its newest version). `counted` says whether its films are now taken out of the stock (true) or it has no entry in the ledger
   * (false); left out, whatever was known about it stays (nothing changed, or it is not known what the failed update did).
   */
  const noteRecord = useCallback(
    (record: PatientRecord, counted?: boolean) => {
      const current = sourceRef.current;
      if (!current) return;
      const settled = new Set(current.settled);
      if (counted === true) settled.add(record.id);
      else if (counted === false) settled.delete(record.id);
      const known = current.records.some((r) => r.id === record.id);
      const records = known ? current.records.map((r) => (r.id === record.id ? record : r)) : [...current.records, record];
      commitSource({ ...current, settled, records });
    },
    [commitSource],
  );

  /** A record that no longer exists (deleted), or whose films were all given back, drops out of the list of old records. */
  const noteGone = useCallback(
    (recordId: string) => {
      const current = sourceRef.current;
      if (!current) return;
      const settled = new Set(current.settled);
      settled.delete(recordId);
      commitSource({ ...current, settled, records: current.records.filter((r) => r.id !== recordId) });
    },
    [commitSource],
  );

  const syncRecord = useCallback(
    async (record: PatientRecord, options: { onlyIfCounted?: boolean } = {}): Promise<StockNotice | null> => {
      if (!user) return null;
      const edit = options.onlyIfCounted === true;
      try {
        // The products are read fresh every time: a list that was loaded long ago (or failed to load) must not decide what is taken.
        const products = await store.listStock(user);
        commitProducts(products);
        if (products.length === 0) return null;
        const match = matchFilm(record.filmType, products);
        const want = match.status === 'found' ? { itemId: match.item.id, count: match.count } : null;
        // A new record whose film names no single product has nothing to take, and no ledger entry to look at.
        if (!want && !edit) {
          noteRecord(record, false);
          return noticeForMatch(match);
        }
        const result = await moves.syncMove(user, record.id, want, edit);
        if (result.status === 'skipped') {
          // Nothing to do for the stock, but the record may have a new film: the old records offered in Stoku must follow it.
          noteRecord(record);
          return null;
        }
        showQuantities(result.plan.changed);
        noteRecord(record, result.plan.move !== null);
        const done = noticeForPlan(result.plan, stockRef.current);
        const why = want ? null : noticeForMatch(match);
        if (done && why) return { message: `${done.message} ${why.message}`, tone: done.tone };
        return done ?? why;
      } catch (e) {
        // What the stock holds for this record is not known now. A record that was never counted is offered in Stoku for it.
        noteRecord(record);
        return noticeForFailure(e, edit);
      }
    },
    [user, commitProducts, showQuantities, noteRecord],
  );

  const releaseRecord = useCallback(
    async (recordId: string): Promise<StockNotice | null> => {
      if (!user) throw new Error('signed-out');
      await ensureStock().catch(() => []);
      let result;
      try {
        result = await moves.syncMove(user, recordId, null);
      } catch (e) {
        // Rules that do not know the ledger yet: nothing was ever taken for this record, so there is nothing to put back.
        if ((e as { code?: string })?.code === 'permission-denied') return null;
        throw e;
      }
      if (result.status === 'skipped') return null;
      showQuantities(result.plan.changed);
      noteGone(recordId);
      return noticeForPlan(result.plan, stockRef.current);
    },
    [user, ensureStock, showQuantities, noteGone],
  );

  const catchUp = useMemo<CatchUp | null>(() => {
    if (!source) return null;
    const plan = planCatchUp(source.records, source.settled, stock);
    return plan.records > 0 ? { ...plan, since: source.since } : null;
  }, [source, stock]);

  const applyCatchUp = useCallback(
    async (onProgress?: (done: number, total: number) => void): Promise<CatchUpResult> => {
      if (!user) throw new Error('signed-out');
      if (!sourceRef.current) return { records: 0, films: 0, error: null };
      // The products, the records and the ledger are read again just before writing: a record saved, deleted or settled since
      // the list was loaded (here or on another phone) is then neither missed nor taken twice.
      const products = await store.listStock(user);
      commitProducts(products);
      const fresh = await readCatchUpSource(user, products);
      if (!fresh) {
        commitSource(null);
        return { records: 0, films: 0, error: null };
      }
      const settled = fresh.settled;
      const plan = planCatchUp(fresh.records, settled, products);
      const finished = new Set<string>();
      let films = 0;
      let error: unknown | null = null;
      try {
        for (const line of plan.lines) {
          for (let start = 0; start < line.entries.length; start += moves.CATCH_UP_CHUNK) {
            const chunk = line.entries.slice(start, start + moves.CATCH_UP_CHUNK);
            const result = await moves.applyCatchUpChunk(user, line.item.id, chunk);
            if (!result.missing) {
              showQuantities(new Map([[line.item.id, result.left]]));
              for (const entry of chunk) finished.add(entry.recordId);
              films += result.taken;
              onProgress?.(finished.size, plan.records);
            }
          }
        }
      } catch (e) {
        error = e;
      }
      commitSource({ ...fresh, settled: new Set([...settled, ...finished]) });
      return { records: finished.size, films, error };
    },
    [user, commitProducts, showQuantities, commitSource],
  );

  const declineCatchUp = useCallback(async () => {
    if (!user) throw new Error('signed-out');
    const current = sourceRef.current;
    if (!current) return;
    const settled = await moves.listMoveIds(user, current.since - DAY);
    const ids = planCatchUp(current.records, settled, stockRef.current).lines.flatMap((line) => line.entries.map((entry) => entry.recordId));
    await moves.declineMoves(user, ids);
    const latest = sourceRef.current;
    if (latest) commitSource({ ...latest, settled: new Set([...settled, ...ids]) });
  }, [user, commitSource]);

  const value = useMemo<StockContextValue>(
    () => ({
      stock,
      buy,
      status,
      loaded,
      productsKnown,
      prepare,
      error,
      load,
      refresh,
      saveItem,
      adjust,
      syncRecord,
      releaseRecord,
      catchUp,
      applyCatchUp,
      declineCatchUp,
      removeItem,
      addToBuy,
      saveBuy,
      toggleBuy,
      removeBuy,
      clearBought,
    }),
    [
      stock,
      buy,
      status,
      loaded,
      productsKnown,
      prepare,
      error,
      load,
      refresh,
      saveItem,
      adjust,
      syncRecord,
      releaseRecord,
      catchUp,
      applyCatchUp,
      declineCatchUp,
      removeItem,
      addToBuy,
      saveBuy,
      toggleBuy,
      removeBuy,
      clearBought,
    ],
  );

  return <StockContext.Provider value={value}>{children}</StockContext.Provider>;
}

export function useStock(): StockContextValue {
  const ctx = useContext(StockContext);
  if (!ctx) throw new Error('useStock must be used within a StockProvider');
  return ctx;
}
