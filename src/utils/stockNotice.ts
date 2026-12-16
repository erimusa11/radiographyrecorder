import { strings } from '@/constants/strings';
import type { StockItem } from '@/types/stock';

import type { FilmMatch } from './filmStock';
import type { MovePlan } from './stockMoves';

const { notice: text } = strings.stockLink;

/** A short sentence about what happened to the stock, added to the message shown after saving, changing or deleting a record. */
export interface StockNotice {
  message: string;
  /** "error" (red) when something needs a person: the product ran out, or the stock could not be updated. */
  tone: 'info' | 'error';
}

/** What a change to the stock did, in words. Nothing is said when nothing changed. */
export function noticeForPlan(plan: MovePlan, products: readonly StockItem[]): StockNotice | null {
  if (plan.missing) return { message: text.missing, tone: 'error' };
  const find = (id: string) => products.find((item) => item.id === id);

  // The same product put back and taken again (a different number of sheets): only the difference is worth telling.
  const delta = new Map<string, number>();
  if (plan.returned) delta.set(plan.returned.itemId, -plan.returned.count);
  if (plan.taken) delta.set(plan.taken.itemId, (delta.get(plan.taken.itemId) ?? 0) + plan.taken.count);

  const parts: string[] = [];
  let tone: StockNotice['tone'] = 'info';
  for (const [id, change] of delta) {
    const item = find(id);
    if (!item) continue;
    const left = plan.after.get(id) ?? item.quantity;
    const taken = plan.taken && plan.taken.itemId === id ? plan.taken : null;
    if (taken && taken.count < taken.wanted) {
      parts.push(taken.count === 0 ? text.tookNone(item.name) : text.tookSome(item.name, taken.count, taken.wanted));
      tone = 'error';
    } else if (change < 0) {
      parts.push(text.gaveBack(item.name, -change, left));
    } else if (change > 0) {
      parts.push(text.took(item.name, change, left));
      if (left === 0) tone = 'error';
    }
  }
  return parts.length > 0 ? { message: text.line(parts), tone } : null;
}

/** Why nothing was taken for a new record, when its film points at no single product. (A film with no product at all is not worth a word.) */
export function noticeForMatch(match: FilmMatch): StockNotice | null {
  if (match.status === 'ambiguous') return { message: text.ambiguous, tone: 'info' };
  if (match.status === 'packed') return { message: text.packed(match.item.name), tone: 'info' };
  return null;
}

/**
 * The stock could not be updated. The record itself was saved (or deleted) all the same.
 * A new record is offered in Stoku to be taken out afterwards; a record that was changed has to be corrected by hand there.
 */
export function noticeForFailure(error: unknown, edit = false): StockNotice {
  const code = (error as { code?: string })?.code ?? '';
  return { message: code === 'permission-denied' ? text.denied : edit ? text.failedEdit : text.failed, tone: 'error' };
}

/** The stock is still being updated when the record has been saved (a slow connection); the page does not wait for it any longer. */
export const pendingNotice: StockNotice = { message: text.pending, tone: 'info' };

/** The message and the stock sentence together, one after the other; the tone is red if either one is. */
export function withStockNotice(message: string, stock: StockNotice | null): StockNotice {
  return stock ? { message: `${message} ${stock.message}`, tone: stock.tone } : { message, tone: 'info' };
}
