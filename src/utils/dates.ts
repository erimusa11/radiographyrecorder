import { strings } from '@/constants/strings';

const MONTHS = ['janar', 'shkurt', 'mars', 'prill', 'maj', 'qershor', 'korrik', 'gusht', 'shtator', 'tetor', 'nëntor', 'dhjetor'];

/** "Janar", "Shkurt", ... for titles. */
export const MONTH_NAMES = MONTHS.map((name) => name.charAt(0).toUpperCase() + name.slice(1));

const pad = (n: number) => String(n).padStart(2, '0');

export function formatTime(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "18 nëntor 2026" (written by hand because the phone's Albanian locale data is not always installed). */
export function formatDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatDateTime(ms: number): string {
  return `${formatDate(ms)} · ${formatTime(ms)}`;
}

const dayKey = (d: Date) => d.getFullYear() * 10000 + d.getMonth() * 100 + d.getDate();

/** "Sot · 14:32", "Dje · 09:10", or the full date for older records. */
export function formatWhen(ms: number, now: number = Date.now()): string {
  const day = new Date(ms);
  const today = new Date(now);
  const yesterday = new Date(now);
  yesterday.setDate(today.getDate() - 1);
  const label =
    dayKey(day) === dayKey(today) ? strings.list.today : dayKey(day) === dayKey(yesterday) ? strings.list.yesterday : formatDate(ms);
  return `${label} · ${formatTime(ms)}`;
}

/** "Jan", "Shk", ... for chart labels. */
export const SHORT_MONTH_NAMES = ['Jan', 'Shk', 'Mar', 'Pri', 'Maj', 'Qer', 'Kor', 'Gus', 'Sht', 'Tet', 'Nën', 'Dhj'];

const WEEKDAYS = ['e diel', 'e hënë', 'e martë', 'e mërkurë', 'e enjte', 'e premte', 'e shtunë'];

/** "E hënë". */
export function formatWeekday(ms: number): string {
  const day = WEEKDAYS[new Date(ms).getDay()];
  return `${day.charAt(0).toUpperCase()}${day.slice(1)}`;
}

/** "E hënë, 15 dhjetor 2026". */
export function formatLongDate(ms: number): string {
  return `${formatWeekday(ms)}, ${formatDate(ms)}`;
}

/** "15 dhjetor" (no year). */
export function formatDayMonth(ms: number): string {
  const d = new Date(ms);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** Midnight at the start of the day that `ms` falls in. */
export function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** The same time of day, `n` calendar days later (or earlier when negative); correct across clock changes. */
export function addDays(ms: number, n: number): number {
  const d = new Date(ms);
  d.setDate(d.getDate() + n);
  return d.getTime();
}

export function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}
