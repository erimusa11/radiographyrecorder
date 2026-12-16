import type { StockItem } from '@/types/stock';

import { foldText } from './text';

// How a "Lloji i filmit" written on a record is tied to a product in the stock (the Stoku tab).
// A film is told by its size ("13 x 18 cm", "18 × 24", "2× [13×18]"), and a product is found by the same size inside its name
// ("Filma 13×18"). No setting is needed: write the size in the product's name and the films are taken from it.

/** What one record takes from the stock: which film, and how many sheets of it. */
export interface FilmUse {
  /** "13x18" for a size (the smaller side first, so "18 x 13" is the same film), otherwise the name in letters and digits only. */
  key: string;
  /** 2 for "2× [13×18]", otherwise 1. */
  count: number;
  /** True when the film is told by its size, which is how a product is found by its name. */
  sized: boolean;
}

const NUMBER = '(\\d{1,3}(?:[.,]\\d{1,2})?)';
const BY = '\\s*[x×*]\\s*';
const SIZE = new RegExp(`${NUMBER}${BY}${NUMBER}`, 'i');
// "2× [13×18]", "2x13x18" or "2 x (13 x 18)": one digit for the number of sheets, then the size. Never "13 x 18" (13 is a side).
const MULTIPLE = new RegExp(`^\\s*([1-9])${BY}[\\[(]?\\s*(?=${NUMBER}${BY}${NUMBER})`, 'i');

/** "13x18" for the first size found in `text`, with the smaller side first. */
function sizeKey(text: string): string | null {
  const found = SIZE.exec(text);
  if (!found) return null;
  const [low, high] = [found[1], found[2]].map((side) => Number(side.replace(',', '.'))).sort((a, b) => a - b);
  return `${low}x${high}`;
}

/** Letters and digits only, ignoring case and accents: "Filma 13×18" and "filma-13x18" read the same ("×" and "*" are an "x"). */
const nameKey = (text: string): string => foldText(text).replace(/[×*]/g, 'x').replace(/[^a-z0-9]+/g, '');

/** Reads a film type. Returns null when it holds nothing to go by. */
export function parseFilm(filmType: string): FilmUse | null {
  const multiple = MULTIPLE.exec(filmType);
  const rest = multiple ? filmType.slice(multiple[0].length) : filmType;
  const size = sizeKey(rest);
  if (size) return { key: size, count: multiple ? Number(multiple[1]) : 1, sized: true };
  const name = nameKey(filmType);
  return name ? { key: name, count: 1, sized: false } : null;
}

/**
 * Products counted in boxes, packs or rolls ("kuti", "pako", "box", "rolë"…) cannot lose a sheet at a time: one exam would take a
 * whole box. Only the start of the unit is looked at, so "kuti (100 copë)" counts too.
 */
const PACK_UNIT = /^(kuti|pako|paket|box|karton|carton|pack|rrotull|rol)/;
export const countsInPacks = (unit: string): boolean => PACK_UNIT.test(foldText(unit));

export type FilmMatch =
  /** One product takes the films. */
  | { status: 'found'; item: StockItem; count: number }
  /** Several products carry this size and nothing tells them apart. Nothing is taken. */
  | { status: 'ambiguous'; items: StockItem[]; count: number }
  /** The product is counted in boxes, not sheets. Nothing is taken. */
  | { status: 'packed'; item: StockItem; count: number }
  /** No product carries this film (`sized`: it is a size, so the person may expect one). */
  | { status: 'none'; sized: boolean };

/** Which product a film type takes its sheets from. */
export function matchFilm(filmType: string, stock: readonly StockItem[]): FilmMatch {
  const use = parseFilm(filmType);
  if (!use) return { status: 'none', sized: false };
  const same = stock.filter((item) => (use.sized ? sizeKey(item.name) === use.key : nameKey(item.name) === use.key));
  if (same.length === 0) return { status: 'none', sized: use.sized };

  let chosen: StockItem | undefined = same.length === 1 ? same[0] : undefined;
  if (!chosen) {
    // Several products carry the size: prefer the one written exactly like the film, then the only one called a film
    // (a "Kasetë 24×30" or a "Letër 24×30" is not what gets used up).
    const exact = same.filter((item) => nameKey(item.name) === nameKey(filmType));
    const films = same.filter((item) => /\bfilm/.test(foldText(item.name)));
    chosen = exact.length === 1 ? exact[0] : films.length === 1 ? films[0] : undefined;
  }
  if (!chosen) return { status: 'ambiguous', items: same, count: use.count };
  return countsInPacks(chosen.unit) ? { status: 'packed', item: chosen, count: use.count } : { status: 'found', item: chosen, count: use.count };
}
