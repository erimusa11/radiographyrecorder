import { strings } from '@/constants/strings';
import { type PatientRecord, VISIT_TYPES, type VisitType } from '@/types/record';
import type { BarItem, ColumnItem, ReportBlock, ReportDoc, TableRow } from '@/types/reportDoc';
import type { BuyItem, StockItem } from '@/types/stock';
import {
  addDays,
  daysInMonth,
  formatDate,
  formatDayMonth,
  formatLongDate,
  formatTime,
  MONTH_NAMES,
  SHORT_MONTH_NAMES,
  startOfDay,
} from '@/utils/dates';
import { countOf, type Report, type Scope, sortByScope, type Tally } from '@/utils/reports';
import { sortBuy, stockLevel } from '@/utils/stock';
import { cleanText, foldText } from '@/utils/text';
import { visitName, visitOf } from '@/utils/visitTypes';

const { reports } = strings;
const text = reports.doc;

/** The month (0 = January) and year a report is about, and whether it covers that month or the whole year. */
export interface Period {
  year: number;
  month: number;
  scope: Scope;
}

export const periodLabel = ({ year, month, scope }: Period): string =>
  scope === 'month' ? reports.periodMonth(MONTH_NAMES[month], year) : reports.periodYear(year);

/** Only the records of the chosen month or year. */
export function inPeriod(records: readonly PatientRecord[], { year, month, scope }: Period): PatientRecord[] {
  return records.filter((record) => {
    const date = new Date(record.examAt);
    return date.getFullYear() === year && (scope === 'year' || date.getMonth() === month);
  });
}

/** Only the records of one category; every record when none is chosen. */
export function inCategory(records: readonly PatientRecord[], category: VisitType | null): readonly PatientRecord[] {
  return category ? records.filter((record) => visitOf(record) === category) : records;
}

/** Writes the chosen category on a finished report: after the period on the title line, and at the end of the file name. */
export function withCategory(doc: ReportDoc, category: VisitType | null): ReportDoc {
  if (!category) return doc;
  const name = visitName(category);
  return { ...doc, period: `${doc.period}  ·  ${name}`, fileName: `${doc.fileName}-${fileSlug(name).toLowerCase()}` };
}

/** How many records fall in the chosen month, and in the whole year it belongs to. */
export function periodTotals(records: readonly PatientRecord[], year: number, month: number): { month: number; year: number } {
  const totals = { month: 0, year: 0 };
  for (const record of records) {
    const date = new Date(record.examAt);
    if (date.getFullYear() !== year) continue;
    totals.year += 1;
    if (date.getMonth() === month) totals.month += 1;
  }
  return totals;
}

/** Letters, digits and dashes only, so every phone, mail app and cloud drive accepts the name. */
export function fileSlug(...parts: string[]): string {
  const slug = parts
    .map((part) =>
      foldText(part)
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, ''),
    )
    .filter(Boolean)
    .join('-');
  return slug.charAt(0).toUpperCase() + slug.slice(1);
}

const pad = (n: number) => String(n).padStart(2, '0');
/** 2026-12-15 */
export const isoDay = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** "4" or "4,2": Albanian writes a comma. */
function decimal(n: number): string {
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace('.', ',');
}

function percent(part: number, total: number): string {
  if (total <= 0 || part <= 0) return '0%';
  const value = Math.round((part / total) * 100);
  return value === 0 ? '<1%' : `${value}%`;
}

interface Count {
  key: string;
  label: string;
  count: number;
}

/** Counts items under a key that ignores case and accents; the name shown is the spelling used most often. */
function countBy<T>(items: readonly T[], keyOf: (item: T) => string, labelOf: (item: T) => string): Count[] {
  const map = new Map<string, { spellings: Map<string, number>; count: number }>();
  for (const item of items) {
    const key = keyOf(item);
    let entry = map.get(key);
    if (!entry) {
      entry = { spellings: new Map(), count: 0 };
      map.set(key, entry);
    }
    entry.count += 1;
    const label = cleanText(labelOf(item));
    if (label) entry.spellings.set(label, (entry.spellings.get(label) ?? 0) + 1);
  }
  return [...map.entries()].map(([key, entry]) => {
    let label = '';
    let uses = -1;
    for (const [spelling, n] of entry.spellings) {
      if (n > uses) {
        label = spelling;
        uses = n;
      }
    }
    return { key, label, count: entry.count };
  });
}

const biggestFirst = (a: Count, b: Count) => b.count - a.count || a.label.localeCompare(b.label);

const toBars = (counts: readonly Count[], total: number): BarItem[] =>
  counts.map((c) => ({ label: c.label, value: c.count, display: `${c.count}  ·  ${percent(c.count, total)}` }));

const bars = (title: string, rows: BarItem[]): ReportBlock => ({ kind: 'bars', title, rows });

/** The one person a record belongs to: by the identity-card number, or by the name when there is none. */
const patientKey = (record: PatientRecord): string => foldText(record.idNumber) || foldText(record.fullName);

function emptyDoc(kind: ReportDoc['kind'], period: string, fileName: string): ReportDoc {
  return { kind, title: text.titles[kind], period, fileName, blocks: [], empty: true };
}

// ─────────────────────────────────────────── Përmbledhje

export function buildOverviewDoc(records: readonly PatientRecord[], period: Period): ReportDoc {
  const label = periodLabel(period);
  const fileName = fileSlug(text.titles.overview, label);
  const list = inPeriod(records, period);
  if (list.length === 0) return emptyDoc('overview', label, fileName);

  const byDay = new Map<number, number>();
  const weekdays = [0, 0, 0, 0, 0, 0, 0];
  const hours = new Map<number, number>();
  const monthly = new Array<number>(12).fill(0);
  const dayOfMonth = new Array<number>(32).fill(0);
  for (const record of list) {
    const date = new Date(record.examAt);
    const day = startOfDay(record.examAt);
    byDay.set(day, (byDay.get(day) ?? 0) + 1);
    weekdays[(date.getDay() + 6) % 7] += 1;
    hours.set(date.getHours(), (hours.get(date.getHours()) ?? 0) + 1);
    monthly[date.getMonth()] += 1;
    dayOfMonth[date.getDate()] += 1;
  }

  const total = list.length;
  let busiest = { day: 0, count: 0 };
  for (const [day, count] of byDay) {
    if (count > busiest.count || (count === busiest.count && day < busiest.day)) busiest = { day, count };
  }

  let chart: ReportBlock;
  if (period.scope === 'month') {
    const length = daysInMonth(period.year, period.month);
    const items: ColumnItem[] = Array.from({ length }, (_, i) => ({
      label: String(i + 1),
      value: dayOfMonth[i + 1],
      showLabel: i === 0 || (i + 1) % 5 === 0,
    }));
    chart = { kind: 'columns', title: text.sections.byDay, subtitle: label, items };
  } else {
    const items: ColumnItem[] = SHORT_MONTH_NAMES.map((name, i) => ({ label: name, value: monthly[i], showLabel: true, highlight: i === period.month }));
    chart = { kind: 'columns', title: text.sections.byMonth, subtitle: label, items };
  }

  const firstHour = Math.min(...hours.keys());
  const lastHour = Math.max(...hours.keys());
  const hourRows: BarItem[] = [];
  for (let hour = firstHour; hour <= lastHour; hour += 1) {
    const count = hours.get(hour) ?? 0;
    hourRows.push({ label: `${pad(hour)}:00 – ${pad((hour + 1) % 24)}:00`, value: count, display: `${count}  ·  ${percent(count, total)}` });
  }

  return {
    kind: 'overview',
    title: text.titles.overview,
    period: label,
    fileName,
    empty: false,
    blocks: [
      {
        kind: 'stats',
        items: [
          { label: text.stats.exams, value: String(total) },
          { label: text.stats.activeDays, value: String(byDay.size) },
          { label: text.stats.perDay, value: decimal(total / byDay.size) },
          { label: text.stats.busiestDay, value: String(busiest.count), sub: formatDayMonth(busiest.day) },
        ],
      },
      chart,
      bars(
        text.sections.byWeekday,
        text.weekdays.map((name, i) => ({ label: name, value: weekdays[i], display: `${weekdays[i]}  ·  ${percent(weekdays[i], total)}` })),
      ),
      bars(text.sections.byHour, hourRows),
    ],
  };
}

// ─────────────────────────────────────────── Ekzaminimet

export function buildExamsDoc(records: readonly PatientRecord[], period: Period): ReportDoc {
  const label = periodLabel(period);
  const fileName = fileSlug(text.titles.exams, label);
  const list = inPeriod(records, period);
  if (list.length === 0) return emptyDoc('exams', label, fileName);

  const total = list.length;
  const exams = countBy(list, (r) => foldText(r.examType), (r) => r.examType).sort(biggestFirst);
  const films = countBy(list, (r) => foldText(r.filmType), (r) => r.filmType).sort(biggestFirst);
  const examName = new Map(exams.map((e) => [e.key, e.label]));
  const filmName = new Map(films.map((f) => [f.key, f.label]));

  const combos = new Map<string, { exam: string; film: string; count: number }>();
  for (const record of list) {
    const exam = foldText(record.examType);
    const film = foldText(record.filmType);
    const key = `${exam}|${film}`;
    const combo = combos.get(key);
    if (combo) combo.count += 1;
    else combos.set(key, { exam: examName.get(exam) ?? record.examType, film: filmName.get(film) ?? record.filmType, count: 1 });
  }
  const comboRows: TableRow[] = [...combos.values()]
    .sort((a, b) => b.count - a.count || a.exam.localeCompare(b.exam) || a.film.localeCompare(b.film))
    .map((combo) => ({
      cells: [combo.exam, combo.film, String(combo.count), percent(combo.count, total)],
      lead: String(combo.count),
      title: combo.exam,
      meta: `${combo.film}  ·  ${percent(combo.count, total)}`,
    }));

  return {
    kind: 'exams',
    title: text.titles.exams,
    period: label,
    fileName,
    empty: false,
    blocks: [
      {
        kind: 'stats',
        items: [
          { label: text.stats.exams, value: String(total) },
          { label: text.stats.examTypes, value: String(exams.length) },
          { label: text.stats.filmTypes, value: String(films.length) },
        ],
      },
      bars(text.sections.examTypes, toBars(exams, total)),
      bars(text.sections.filmsUsed, toBars(films, total)),
      {
        kind: 'table',
        title: text.sections.combos,
        columns: [
          { label: text.columns.exam, weight: 4 },
          { label: text.columns.film, weight: 4 },
          { label: text.columns.count, align: 'right', weight: 1.4 },
          { label: text.columns.share, align: 'right', weight: 1.4 },
        ],
        rows: comboRows,
        foot: [text.total, '', String(total), '100%'],
      },
    ],
  };
}

// ─────────────────────────────────────────── Pacientët

const AGE_LIMITS = [12, 17, 39, 59] as const;
const ageGroupOf = (age: number): number => {
  const group = AGE_LIMITS.findIndex((limit) => age <= limit);
  return group === -1 ? AGE_LIMITS.length : group;
};

/** How many named places are listed on their own before the rest are put together under "Të tjera". */
const TOP_PLACES = 8;

export function buildPatientsDoc(records: readonly PatientRecord[], period: Period): ReportDoc {
  const label = periodLabel(period);
  const fileName = fileSlug(text.titles.patients, label);
  const list = inPeriod(records, period);
  if (list.length === 0) return emptyDoc('patients', label, fileName);

  const total = list.length;
  const visits = new Map<string, number>();
  const groups = new Array<number>(AGE_LIMITS.length + 1).fill(0);
  let ageSum = 0;
  for (const record of list) {
    const key = patientKey(record);
    visits.set(key, (visits.get(key) ?? 0) + 1);
    groups[ageGroupOf(record.age)] += 1;
    ageSum += record.age;
  }
  const returning = [...visits.values()].filter((n) => n > 1).length;

  const places = countBy(list, (r) => foldText(r.residence), (r) => r.residence);
  const named = places.filter((p) => p.key !== '').sort(biggestFirst);
  const unnamed = places.find((p) => p.key === '')?.count ?? 0;
  const shown = named.slice(0, TOP_PLACES);
  const restCount = named.slice(TOP_PLACES).reduce((sum, p) => sum + p.count, 0);
  const placeRows: Count[] = [...shown];
  if (restCount > 0) placeRows.push({ key: '*other', label: text.other, count: restCount });
  if (unnamed > 0) placeRows.push({ key: '*none', label: text.noResidence, count: unnamed });

  return {
    kind: 'patients',
    title: text.titles.patients,
    period: label,
    fileName,
    empty: false,
    blocks: [
      {
        kind: 'stats',
        items: [
          { label: text.stats.exams, value: String(total) },
          { label: text.stats.patients, value: String(visits.size) },
          { label: text.stats.averageAge, value: decimal(ageSum / total) },
          { label: text.stats.returning, value: String(returning), sub: text.stats.returningSub },
        ],
      },
      bars(
        text.sections.byAge,
        text.ageGroups.map((name, i) => ({ label: name, value: groups[i], display: `${groups[i]}  ·  ${percent(groups[i], total)}` })),
      ),
      bars(text.sections.byResidence, toBars(placeRows, total)),
    ],
  };
}

// ─────────────────────────────────────────── Kategoritë

export function buildCategoriesDoc(records: readonly PatientRecord[], period: Period): ReportDoc {
  const label = periodLabel(period);
  const fileName = fileSlug(text.titles.categories, label);
  const list = inPeriod(records, period);
  if (list.length === 0) return emptyDoc('categories', label, fileName);

  // One slot for each category, in their usual order, and a last one for the records saved before the category existed.
  const names = [...VISIT_TYPES.map(visitName), text.unassigned];
  const slotOf = (record: PatientRecord): number => {
    const visit = visitOf(record);
    return visit ? VISIT_TYPES.indexOf(visit) : VISIT_TYPES.length;
  };

  const total = list.length;
  const totals = new Array<number>(names.length).fill(0);
  // A month is told day by day (the key is the start of the day); a year month by month (the key is the month, 0 = January).
  const groups = new Map<number, number[]>();
  for (const record of list) {
    const slot = slotOf(record);
    totals[slot] += 1;
    const key = period.scope === 'month' ? startOfDay(record.examAt) : new Date(record.examAt).getMonth();
    let row = groups.get(key);
    if (!row) {
      row = new Array<number>(names.length).fill(0);
      groups.set(key, row);
    }
    row[slot] += 1;
  }
  // "Pa caktuar" only appears when there are such records, so a clean history has just the three categories.
  const shown = totals[VISIT_TYPES.length] > 0 ? names.length : VISIT_TYPES.length;

  const rows: TableRow[] = [...groups.entries()]
    .sort(([a], [b]) => a - b)
    .map(([key, counts]) => {
      const rowTotal = counts.reduce((sum, n) => sum + n, 0);
      const title = period.scope === 'month' ? formatDayMonth(key) : MONTH_NAMES[key];
      return {
        cells: [title, ...counts.slice(0, shown).map(String), String(rowTotal)],
        lead: String(rowTotal),
        title,
        // Each "name number" pair is written with no-break spaces, so a long line wraps between pairs and never inside one.
        meta: counts
          .slice(0, shown)
          .map((n, i) => (n > 0 ? `${names[i]} ${n}`.replace(/ /g, ' ') : ''))
          .filter(Boolean)
          .join('  ·  '),
      };
    });

  return {
    kind: 'categories',
    title: text.titles.categories,
    period: label,
    fileName,
    empty: false,
    blocks: [
      {
        kind: 'stats',
        items: [
          { label: text.stats.exams, value: String(total) },
          ...VISIT_TYPES.map((type, i) => ({ label: visitName(type), value: String(totals[i]), sub: percent(totals[i], total) })),
        ],
      },
      bars(
        text.sections.byCategory,
        names.slice(0, shown).map((name, i) => ({ label: name, value: totals[i], display: `${totals[i]}  ·  ${percent(totals[i], total)}` })),
      ),
      {
        kind: 'table',
        title: period.scope === 'month' ? text.sections.categoryByDay : text.sections.categoryByMonth,
        subtitle: label,
        columns: [
          { label: period.scope === 'month' ? text.columns.day : text.columns.month, weight: 2.4 },
          ...names.slice(0, shown).map((name) => ({ label: name, align: 'right' as const, weight: 2 })),
          { label: text.total, align: 'right' as const, weight: 1.6 },
        ],
        rows,
        foot: [text.total, ...totals.slice(0, shown).map(String), String(total)],
      },
    ],
  };
}

// ─────────────────────────────────────────── Regjistri ditor

export function buildRegisterDoc(records: readonly PatientRecord[], day: number): ReportDoc {
  const start = startOfDay(day);
  const end = addDays(start, 1);
  const label = formatLongDate(start);
  const fileName = fileSlug(strings.reports.kinds.register, isoDay(start));
  const list = records
    .filter((r) => r.examAt >= start && r.examAt < end)
    .sort((a, b) => a.examAt - b.examAt || a.fullName.localeCompare(b.fullName));
  if (list.length === 0) return emptyDoc('register', label, fileName);

  const total = list.length;
  const patients = new Set(list.map(patientKey)).size;
  const rows: TableRow[] = list.map((record, i) => {
    const visit = visitOf(record);
    return {
      cells: [
        String(i + 1),
        formatTime(record.examAt),
        record.fullName,
        String(record.age),
        record.referringDoctor || '–',
        record.examType,
        record.filmType,
        visit ? visitName(visit) : '–',
      ],
      lead: formatTime(record.examAt),
      title: record.fullName,
      meta: [
        strings.list.years(record.age),
        record.examType,
        record.filmType,
        record.referringDoctor ? strings.list.doctor(record.referringDoctor) : '',
        visit ? visitName(visit) : '',
      ]
        .filter(Boolean)
        .join('  ·  '),
    };
  });
  const exams = countBy(list, (r) => foldText(r.examType), (r) => r.examType).sort(biggestFirst);
  const films = countBy(list, (r) => foldText(r.filmType), (r) => r.filmType).sort(biggestFirst);

  return {
    kind: 'register',
    title: text.titles.register,
    period: label,
    fileName,
    empty: false,
    blocks: [
      {
        kind: 'stats',
        items: [
          { label: text.stats.exams, value: String(total) },
          { label: text.stats.patients, value: String(patients) },
          { label: text.stats.hours, value: `${formatTime(list[0].examAt)} – ${formatTime(list[total - 1].examAt)}` },
        ],
      },
      {
        kind: 'table',
        title: text.sections.register,
        columns: [
          { label: text.columns.number, align: 'right', weight: 0.9 },
          { label: text.columns.time, weight: 1.3 },
          { label: text.columns.patient, weight: 3.6 },
          { label: text.columns.age, align: 'right', weight: 1.1 },
          { label: text.columns.doctor, weight: 2.7 },
          { label: text.columns.exam, weight: 2.6 },
          { label: text.columns.film, weight: 2.4 },
          { label: text.columns.category, weight: 2.5 },
        ],
        rows,
      },
      bars(text.sections.examTypes, toBars(exams, total)),
      bars(text.sections.filmsUsed, toBars(films, total)),
    ],
  };
}

// ─────────────────────────────────────────── Stoku

export function buildStockDoc(stock: readonly StockItem[], buy: readonly BuyItem[], now: number): ReportDoc {
  const label = text.asOf(formatDate(now));
  const fileName = fileSlug(strings.reports.kinds.stock, isoDay(now));
  if (stock.length === 0 && buy.length === 0) return emptyDoc('stock', label, fileName);

  const rank = { out: 0, low: 1, ok: 2 } as const;
  const products = [...stock].sort(
    (a, b) => rank[stockLevel(a)] - rank[stockLevel(b)] || foldText(a.name).localeCompare(foldText(b.name)),
  );
  const status = { out: strings.stock.out, low: strings.stock.low, ok: text.stockOk } as const;
  const stockRows: TableRow[] = products.map((item) => {
    const level = stockLevel(item);
    const minimum = item.minQuantity > 0 ? strings.stock.minimum(item.minQuantity, '') : '';
    return {
      cells: [item.name, String(item.quantity), item.unit || '–', item.minQuantity > 0 ? String(item.minQuantity) : '–', status[level]],
      lead: String(item.quantity),
      title: item.name,
      meta: [item.unit, minimum, level === 'ok' ? '' : status[level]].filter(Boolean).join('  ·  '),
      tone: level === 'out' ? 'danger' : level === 'low' ? 'warning' : undefined,
    };
  });
  const lines = sortBuy(buy);
  const buyRows: TableRow[] = lines.map((line) => ({
    cells: [line.name, String(line.quantity), line.unit || '–', line.done ? text.bought : text.toBuy],
    lead: String(line.quantity),
    title: line.name,
    meta: [line.unit, line.done ? text.bought : text.toBuy].filter(Boolean).join('  ·  '),
  }));

  const blocks: ReportBlock[] = [
    {
      kind: 'stats',
      items: [
        { label: text.stats.products, value: String(stock.length) },
        { label: text.stats.low, value: String(products.filter((p) => stockLevel(p) === 'low').length) },
        { label: text.stats.out, value: String(products.filter((p) => stockLevel(p) === 'out').length) },
        { label: text.stats.toBuy, value: String(lines.filter((l) => !l.done).length) },
      ],
    },
  ];
  if (stockRows.length > 0) {
    blocks.push({
      kind: 'table',
      title: text.sections.stockList,
      columns: [
        { label: text.columns.product, weight: 5 },
        { label: text.columns.quantity, align: 'right', weight: 1.6 },
        { label: text.columns.unit, weight: 2 },
        { label: text.columns.minimum, align: 'right', weight: 1.8 },
        { label: text.columns.status, weight: 2.4 },
      ],
      rows: stockRows,
    });
  }
  if (buyRows.length > 0) {
    blocks.push({
      kind: 'table',
      title: text.sections.buyList,
      columns: [
        { label: text.columns.product, weight: 5 },
        { label: text.columns.quantity, align: 'right', weight: 1.6 },
        { label: text.columns.unit, weight: 2 },
        { label: text.columns.status, weight: 2.8 },
      ],
      rows: buyRows,
    });
  }
  return { kind: 'stock', title: text.titles.stock, period: label, fileName, empty: false, blocks };
}

// ─────────────────────────────────────────── Mjekët (the screen has its own cards; this is what goes into the PDF)

export function buildDoctorsDoc(report: Report, period: Period): ReportDoc {
  const { scope } = period;
  const label = periodLabel(period);
  const fileName = fileSlug(text.titles.doctors, label);
  const total = countOf(report.totals, scope);
  if (total === 0) return emptyDoc('doctors', label, fileName);

  const active = sortByScope(report.doctors, scope).filter((d) => countOf(d, scope) > 0);
  // The records with no doctor written always come last.
  const doctors = [...active.filter((d) => !d.none), ...active.filter((d) => d.none)];
  const nameOf = (d: { none: boolean; label: string }) => (d.none ? reports.noDoctor : d.label);

  const blocks: ReportBlock[] = [
    {
      kind: 'stats',
      items: [
        { label: text.stats.referrals, value: String(total) },
        { label: text.stats.activeDoctors, value: String(doctors.filter((d) => !d.none).length) },
      ],
    },
    bars(
      text.sections.doctors,
      doctors.map((d) => ({ label: nameOf(d), value: countOf(d, scope), display: `${countOf(d, scope)}  ·  ${percent(countOf(d, scope), total)}` })),
    ),
  ];

  for (const doctor of doctors) {
    const count = countOf(doctor, scope);
    const combos = sortByScope(doctor.combos, scope).filter((c) => countOf(c, scope) > 0);
    blocks.push({
      kind: 'table',
      title: nameOf(doctor),
      subtitle: `${count} ${reports.referrals}  ·  ${percent(count, total)}`,
      columns: [
        { label: text.columns.exam, weight: 4 },
        { label: text.columns.film, weight: 4 },
        { label: text.columns.count, align: 'right', weight: 1.4 },
      ],
      rows: combos.map((c) => ({ cells: [c.exam, c.film, String(countOf(c, scope))], lead: String(countOf(c, scope)), title: c.exam, meta: c.film })),
      foot: [text.total, '', String(count)],
    });
  }

  const asBars = (items: readonly Tally[]): BarItem[] =>
    sortByScope(items, scope)
      .filter((item) => countOf(item, scope) > 0)
      .map((item) => ({ label: item.label, value: countOf(item, scope), display: `${countOf(item, scope)}  ·  ${percent(countOf(item, scope), total)}` }));
  blocks.push(bars(`${text.sections.allDoctors}: ${reports.exams.toLowerCase()}`, asBars(report.exams)));
  blocks.push(bars(`${text.sections.allDoctors}: ${reports.films.toLowerCase()}`, asBars(report.films)));

  return { kind: 'doctors', title: text.titles.doctors, period: label, fileName, empty: false, blocks };
}
