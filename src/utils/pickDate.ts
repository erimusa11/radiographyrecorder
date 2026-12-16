/** Pure helpers for the date and time picker (no React, so they can be tested on their own). */

/** How many years back an exam date can be picked (the same reach as the month arrows in the reports). */
export const YEARS_BACK = 5;

/** Midnight at the start of the first day that can be picked: 1 January, `YEARS_BACK` years before the year of `now`. */
export function earliestPickable(now: number): number {
  return new Date(new Date(now).getFullYear() - YEARS_BACK, 0, 1).getTime();
}

/** `delta` months after (or before, when negative) the month `year`/`month` (month 0 is January); the year follows along. */
export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const index = year * 12 + month + delta;
  return { year: Math.floor(index / 12), month: ((index % 12) + 12) % 12 };
}

/**
 * The calendar of one month as rows of seven cells, Monday first. A cell is the day number, or null for the blank cells
 * before the 1st and after the last day (every row is full, so a month takes four to six rows).
 */
export function monthGrid(year: number, month: number): (number | null)[][] {
  const days = new Date(year, month + 1, 0).getDate();
  // getDay(): 0 is Sunday. Monday first means Monday is column 0 and Sunday is column 6.
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const cells: (number | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7 !== 0) cells.push(null);
  const rows: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}

/** The moment (milliseconds) at `hour`:`minute` on that day of the phone's own time zone, with no seconds. */
export function composeMoment(year: number, month: number, day: number, hour: number, minute: number): number {
  return new Date(year, month, day, hour, minute, 0, 0).getTime();
}

/** Reads what was typed into the hour or minute box: digits only, kept between 0 and `max`; an empty box counts as 0. */
export function clampPart(text: string, max: number): number {
  const digits = text.replace(/\D/g, '');
  if (!digits) return 0;
  return Math.min(max, Number(digits));
}

/** Two digits: 7 becomes "07". */
export const twoDigits = (n: number): string => String(n).padStart(2, '0');
