import { collection, doc, getDocs, limit, orderBy, query, runTransaction, serverTimestamp, Timestamp, where, writeBatch } from 'firebase/firestore';

import { LOCAL_STOCK, STOCK } from '@/lib/stock';
import { exclusiveLocal, firestore, isLocal, READ_TIMEOUT_MS, readLocal, WRITE_TIMEOUT_MS, writeLocal } from '@/lib/storage';
import type { StockItem, StockMove } from '@/types/stock';
import type { AppUser } from '@/types/user';
import { allocate, type MovePlan, planMove, type Want } from '@/utils/stockMoves';
import { withTimeout } from '@/utils/withTimeout';

// The ledger: which product gave how many sheets to which record. One document per record, in /stockMoves/{recordId}.
// It is what makes the stock follow the records exactly: editing a record puts back what it took and takes the new film,
// deleting it puts the sheets back, and saving the same thing twice changes nothing.
//
// The record itself is saved first and on its own, so a problem here (no connection, rules not published yet) can never stop a
// patient from being saved; the stock is then updated in a second step, and the old-record catch-up picks up anything missed.

const MOVES = 'stockMoves';
/** The development demo account keeps the ledger on this device (see storage.ts), as one object by record id. */
const LOCAL_MOVES = 'rr.demo.stockmoves.v1';

/**
 * A Firestore write holds at most 500 changes: one product and this many ledger entries stay well below that. The rules look up
 * the staff list for every change, which would break the limit of 20 lookups per transaction, but Firestore counts a document that
 * is looked up again and again once (checked on the emulator: 400 changes pass, 21 different documents do not).
 */
export const CATCH_UP_CHUNK = 400;
const MOVE_LIMIT = 5000;

type LocalMoves = Record<string, StockMove & { createdAt: number; updatedAt: number }>;

const moveOf = (data: { itemId?: unknown; quantity?: unknown }): StockMove => ({
  itemId: String(data.itemId ?? ''),
  quantity: Math.max(0, Number(data.quantity ?? 0)),
});

export type MoveResult = { status: 'skipped' } | { status: 'done'; plan: MovePlan };

/**
 * Makes the stock match what one record needs: puts back whatever the record took before (if anything) and takes `want`
 * (null: nothing, for example when the record is being deleted). All in one transaction, so two phones saving at the same
 * moment never lose a change and a half-done update cannot happen.
 *
 * With `onlyIfCounted` nothing is done unless the record already took films from a product: for changing an old record
 * whose films were never taken out of the stock, which would otherwise be taken now by accident.
 */
export async function syncMove(user: AppUser, recordId: string, want: Want | null, onlyIfCounted = false): Promise<MoveResult> {
  if (isLocal(user)) return syncLocal(recordId, want, onlyIfCounted);
  const db = firestore();
  return withTimeout(
    runTransaction(db, async (tx): Promise<MoveResult> => {
      // Every read first, then the writes.
      const moveRef = doc(db, MOVES, recordId);
      const moveSnap = await tx.get(moveRef);
      const old = moveSnap.exists() ? moveOf(moveSnap.data()) : null;
      if (onlyIfCounted && (!old || old.itemId === '')) return { status: 'skipped' };

      const current = new Map<string, number>();
      for (const id of new Set([old?.itemId, want?.itemId].filter((value): value is string => !!value))) {
        const snap = await tx.get(doc(db, STOCK, id));
        if (snap.exists()) current.set(id, Number(snap.data().quantity ?? 0));
      }
      const plan = planMove(old, want, current);
      if (plan.unchanged && !plan.missing) return { status: 'skipped' };

      for (const [id, quantity] of plan.changed) {
        tx.update(doc(db, STOCK, id), { quantity, updatedAt: serverTimestamp(), updatedBy: user.uid });
      }
      if (plan.move) {
        const fields = { itemId: plan.move.itemId, quantity: plan.move.quantity, updatedAt: serverTimestamp(), updatedBy: user.uid };
        if (moveSnap.exists()) tx.update(moveRef, fields);
        else tx.set(moveRef, { ...fields, createdAt: serverTimestamp(), createdBy: user.uid });
      } else if (moveSnap.exists()) {
        tx.delete(moveRef);
      }
      return { status: 'done', plan };
    }),
    WRITE_TIMEOUT_MS,
  );
}

function syncLocal(recordId: string, want: Want | null, onlyIfCounted: boolean): Promise<MoveResult> {
  return exclusiveLocal(async (): Promise<MoveResult> => {
    const moves = await readLocal<LocalMoves>(LOCAL_MOVES, {});
    const entry = moves[recordId];
    const old = entry ? moveOf(entry) : null;
    if (onlyIfCounted && (!old || old.itemId === '')) return { status: 'skipped' };

    const stock = await readLocal<StockItem[]>(LOCAL_STOCK, []);
    const plan = planMove(old, want, new Map(stock.map((item) => [item.id, item.quantity])));
    if (plan.unchanged && !plan.missing) return { status: 'skipped' };

    const now = Date.now();
    if (plan.changed.size > 0) {
      await writeLocal(
        LOCAL_STOCK,
        stock.map((item) => (plan.changed.has(item.id) ? { ...item, quantity: plan.changed.get(item.id) ?? item.quantity, updatedAt: now } : item)),
      );
    }
    const next = { ...moves };
    if (plan.move) next[recordId] = { ...plan.move, createdAt: entry?.createdAt ?? now, updatedAt: now };
    else delete next[recordId];
    await writeLocal(LOCAL_MOVES, next);
    return { status: 'done', plan };
  });
}

/**
 * The ids of the records that already have an entry, among those entered at or after `since` (milliseconds). At most `MOVE_LIMIT`
 * are read, the newest first, so that the entries of recent records are never the ones left out.
 */
export async function listMoveIds(user: AppUser, since: number): Promise<Set<string>> {
  if (isLocal(user)) return new Set(Object.keys(await readLocal<LocalMoves>(LOCAL_MOVES, {})));
  const snapshot = await withTimeout(
    getDocs(query(collection(firestore(), MOVES), where('createdAt', '>=', Timestamp.fromMillis(since)), orderBy('createdAt', 'desc'), limit(MOVE_LIMIT))),
    READ_TIMEOUT_MS * 2,
  );
  return new Set(snapshot.docs.map((d) => d.id));
}

export interface ChunkResult {
  /** Sheets taken in all, of the `wanted`. */
  taken: number;
  wanted: number;
  /** The product's quantity afterwards. */
  left: number;
  /** The product was deleted meanwhile: nothing was written. */
  missing: boolean;
}

/**
 * Takes the sheets of some old records (up to `CATCH_UP_CHUNK`, oldest first) out of one product, and writes their ledger entries,
 * as a single all-or-nothing change. If one of the records got an entry meanwhile (another phone did the same), the rules refuse
 * the write and the whole chunk is refused, so nothing is ever taken twice.
 */
export async function applyCatchUpChunk(user: AppUser, itemId: string, entries: readonly { recordId: string; count: number }[]): Promise<ChunkResult> {
  const wanted = entries.reduce((sum, entry) => sum + entry.count, 0);
  if (isLocal(user)) {
    return exclusiveLocal(async () => {
      const moves = await readLocal<LocalMoves>(LOCAL_MOVES, {});
      const stock = await readLocal<StockItem[]>(LOCAL_STOCK, []);
      const product = stock.find((item) => item.id === itemId);
      if (!product) return { taken: 0, wanted, left: 0, missing: true };
      if (entries.some((entry) => moves[entry.recordId])) throw Object.assign(new Error('permission-denied'), { code: 'permission-denied' });
      const given = allocate(entries, product.quantity);
      const taken = given.reduce((sum, entry) => sum + entry.taken, 0);
      const now = Date.now();
      const next = { ...moves };
      for (const entry of given) next[entry.recordId] = { itemId, quantity: entry.taken, createdAt: now, updatedAt: now };
      await writeLocal(LOCAL_STOCK, stock.map((item) => (item.id === itemId ? { ...item, quantity: item.quantity - taken, updatedAt: now } : item)));
      await writeLocal(LOCAL_MOVES, next);
      return { taken, wanted, left: product.quantity - taken, missing: false };
    });
  }

  const db = firestore();
  return withTimeout(
    runTransaction(db, async (tx): Promise<ChunkResult> => {
      const itemRef = doc(db, STOCK, itemId);
      const snap = await tx.get(itemRef);
      if (!snap.exists()) return { taken: 0, wanted, left: 0, missing: true };
      const have = Number(snap.data().quantity ?? 0);
      const given = allocate(entries, have);
      const taken = given.reduce((sum, entry) => sum + entry.taken, 0);
      if (taken > 0) tx.update(itemRef, { quantity: have - taken, updatedAt: serverTimestamp(), updatedBy: user.uid });
      for (const entry of given) {
        tx.set(doc(db, MOVES, entry.recordId), {
          itemId,
          quantity: entry.taken,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: user.uid,
          updatedBy: user.uid,
        });
      }
      return { taken, wanted, left: have - taken, missing: false };
    }),
    WRITE_TIMEOUT_MS * 2,
  );
}

/** Marks records as settled without taking anything ("Mos i zbrit"): they are not offered again. */
export async function declineMoves(user: AppUser, recordIds: readonly string[]): Promise<void> {
  if (recordIds.length === 0) return;
  if (isLocal(user)) {
    await exclusiveLocal(async () => {
      const moves = await readLocal<LocalMoves>(LOCAL_MOVES, {});
      const now = Date.now();
      const next = { ...moves };
      for (const id of recordIds) if (!next[id]) next[id] = { itemId: '', quantity: 0, createdAt: now, updatedAt: now };
      await writeLocal(LOCAL_MOVES, next);
    });
    return;
  }
  const db = firestore();
  for (let start = 0; start < recordIds.length; start += CATCH_UP_CHUNK) {
    const batch = writeBatch(db);
    for (const id of recordIds.slice(start, start + CATCH_UP_CHUNK)) {
      batch.set(doc(db, MOVES, id), {
        itemId: '',
        quantity: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: user.uid,
        updatedBy: user.uid,
      });
    }
    await withTimeout(batch.commit(), WRITE_TIMEOUT_MS * 2);
  }
}
