/**
 * A report written down as plain data: the screen draws it as cards and bars, the PDF as a printed page of plain tables
 * (no bars or charts). Both read the same document, so the numbers on the phone are always the numbers in the file.
 */
export type ReportKind = 'doctors' | 'overview' | 'exams' | 'patients' | 'categories' | 'register' | 'stock';

export interface StatItem {
  label: string;
  value: string;
  sub?: string;
}

export interface BarItem {
  label: string;
  value: number;
}

export interface ColumnItem {
  label: string;
  value: number;
  /** Charts with many columns write only some of the labels, so they stay readable. */
  showLabel: boolean;
  highlight?: boolean;
}

export interface TableColumn {
  label: string;
  align?: 'left' | 'right' | 'center';
  /** How much of the page width the column gets, compared with the others. */
  weight?: number;
}

/** One row. `cells` is the printed row; `lead`, `title` and `meta` are the same row as a card on the phone. */
export interface TableRow {
  cells: string[];
  lead?: string;
  title: string;
  meta?: string;
  /** A row that needs attention: low stock, or nothing left. */
  tone?: 'warning' | 'danger';
}

export type ReportBlock =
  | { kind: 'stats'; items: StatItem[] }
  | { kind: 'bars'; title: string; subtitle?: string; rows: BarItem[] }
  /** `heads` are the two column names the PDF prints it under ("Dita", "Numri"): it is a plain table there, never a chart. */
  | { kind: 'columns'; title: string; subtitle?: string; items: ColumnItem[]; heads: [string, string] }
  | { kind: 'table'; title: string; subtitle?: string; columns: TableColumn[]; rows: TableRow[]; foot?: string[] };

export interface ReportDoc {
  kind: ReportKind;
  title: string;
  /** "Nëntor 2026", "Viti 2026", "E hënë, 15 dhjetor 2026". */
  period: string;
  /** The PDF's name without ".pdf": letters, digits and dashes only. */
  fileName: string;
  blocks: ReportBlock[];
  /** True when there is nothing to report for this period (the PDF is not offered). */
  empty: boolean;
}
