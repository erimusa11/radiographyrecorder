import type { PatientRecord } from '@/types/record';
import type { StockItem, StockMove } from '@/types/stock';

import { matchFilm } from './filmStock';
import { MAX_QUANTITY } from './stock';
import { foldText } from './text';

// The arithmetic behind "a record takes its film out of the stock". Kept free of Firebase and of the screen, so that it can be
// tested on its own and the phone's storage and the database run exactly the same rules.
//
// Every record that took films has an entry in the ledger (`stockMoves`): which product, and how many sheets were really taken.
// Changing or deleting the record puts exactly those back first, so the stock never drifts, whatever happens to the product's name.

/** What a record needs now: this product, this many sheets. */
export interface Want {
  itemId: string;
  count: number;
}

export interface MovePlan {
  /** The quantity every product involved will have afterwards (including the ones that stay as they are). */
  after: Map<string, number>;
  /** Only the products whose quantity has to be written. */
  changed: Map<string, number>;
  /** The ledger entry afterwards. Null: none (an existing one is deleted). */
  move: StockMove | null;
  /** Sheets put back, into the product they came from. */
  returned: { itemId: string; count: number } | null;
  /** Sheets taken now: `count` of the `wanted` (fewer when the stock ran out). */
  taken: { itemId: string; count: number; wanted: number } | null;
  /** The product that should have lost the sheets no longer exists. */
  missing: boolean;
  /** Nothing to write at all: the same product and the same sheets as before. */
  unchanged: boolean;
}

/**
 * Works out what putting `old` back and then taking `want` does to the stock.
 * `current` holds the quantity of each product that exists (a product that was deleted is simply not in it).
 * The quantity never goes below 0: when there is not enough, what is there is taken and the ledger says so.
 */
export function planMove(old: StockMove | null, want: Want | null, current: ReadonlyMap<string, number>): MovePlan {
  const after = new Map<string, number>();
  const level = (id: string) => after.get(id) ?? current.get(id);

  let returned: MovePlan['returned'] = null;
  // An entry with no product ('') was settled without taking anything: there is nothing to put back.
  if (old && old.itemId && old.quantity > 0 && current.has(old.itemId)) {
    after.set(old.itemId, Math.min(MAX_QUANTITY, (current.get(old.itemId) ?? 0) + old.quantity));
    returned = { itemId: old.itemId, count: old.quantity };
  }

  let taken: MovePlan['taken'] = null;
  let move: StockMove | null = null;
  let missing = false;
  if (want) {
    const have = level(want.itemId);
    if (have === undefined) {
      missing = true;
    } else {
      const count = Math.min(want.count, have);
      after.set(want.itemId, have - count);
      taken = { itemId: want.itemId, count, wanted: want.count };
      move = { itemId: want.itemId, quantity: count };
    }
  }

  // The products that are really different afterwards. (A sheet put back and taken again nets out to nothing.)
  const changed = new Map<string, number>();
  for (const [id, quantity] of after) if (quantity !== current.get(id)) changed.set(id, quantity);
  const unchanged = changed.size === 0 && (old === null ? move === null : move !== null && old.itemId === move.itemId && old.quantity === move.quantity);
  return { after, changed, move, returned, taken, missing, unchanged };
}

/** One old record that takes films out of a product. */
export interface CatchUpEntry {
  recordId: string;
  /** Sheets the record needs ("2× [13×18]" needs 2). */
  count: number;
  /** Sheets the product can still give for it (fewer than `count` when it runs out). */
  taken: number;
}

/** All the old records for one product. */
export interface CatchUpLine {
  item: StockItem;
  /** The oldest record first: when a product runs out, the newest records are the ones left short. */
  entries: CatchUpEntry[];
  /** Sheets all these records needed. */
  films: number;
  /** Sheets the product can give (never more than it holds). */
  taken: number;
  /** Sheets that are missing: the product runs out before them. */
  short: number;
  /** The quantity left in the product if all this is taken. */
  after: number;
}

export interface CatchUpPlan {
  lines: CatchUpLine[];
  records: number;
  films: number;
  taken: number;
  short: number;
}

/**
 * Which records saved before this was automatic should still be taken out of the stock, and how much that is for each product.
 *
 * A record counts when it is not in the ledger yet, its film belongs to exactly one product, and it was entered after that product
 * was added: the number a person typed when adding the product is what was in the store room then, so the films used before are
 * already left out of it.
 */
export function planCatchUp(records: readonly PatientRecord[], settled: ReadonlySet<string>, stock: readonly StockItem[]): CatchUpPlan {
  const lines = new Map<string, CatchUpLine>();
  const oldestFirst = [...records].sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const record of oldestFirst) {
    if (settled.has(record.id)) continue;
    const match = matchFilm(record.filmType, stock);
    if (match.status !== 'found') continue;
    const { item, count } = match;
    if (record.createdAt < item.createdAt) continue;
    let line = lines.get(item.id);
    if (!line) {
      line = { item, entries: [], films: 0, taken: 0, short: 0, after: item.quantity };
      lines.set(item.id, line);
    }
    const taken = Math.min(count, line.after);
    line.entries.push({ recordId: record.id, count, taken });
    line.films += count;
    line.taken += taken;
    line.short += count - taken;
    line.after -= taken;
  }
  const list = [...lines.values()].sort((a, b) => {
    const fa = foldText(a.item.name);
    const fb = foldText(b.item.name);
    return fa < fb ? -1 : fa > fb ? 1 : 0;
  });
  return {
    lines: list,
    records: list.reduce((sum, line) => sum + line.entries.length, 0),
    films: list.reduce((sum, line) => sum + line.films, 0),
    taken: list.reduce((sum, line) => sum + line.taken, 0),
    short: list.reduce((sum, line) => sum + line.short, 0),
  };
}

/** Hands out `entries` sheet by sheet from `available` (the oldest first); used when the catch-up is written. */
export function allocate(entries: readonly { recordId: string; count: number }[], available: number): { recordId: string; taken: number }[] {
  let left = available;
  return entries.map(({ recordId, count }) => {
    const taken = Math.min(count, left);
    left -= taken;
    return { recordId, taken };
  });
}
