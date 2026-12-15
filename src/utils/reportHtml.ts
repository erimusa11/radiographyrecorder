import { LOGO_HEIGHT, LOGO_WIDTH, LUNGS_PATH, RING_PATH } from '@/components/brand/logoPaths';
import { strings } from '@/constants/strings';
import type { ReportBlock, ReportDoc, TableColumn } from '@/types/reportDoc';
import { formatDateTime } from '@/utils/dates';

const AQUA = '#43D5D1';
const AZURE = '#21B2E8';

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Everything that came from a patient record or a typed name goes through here before it is written into the page. */
export const escapeHtml = (value: string): string => value.replace(/[&<>"']/g, (char) => ESCAPES[char]);

/** The logo drawn from its own vectors, so the PDF needs no image file. */
function logoSvg(width: number): string {
  const height = Math.round((width * LOGO_HEIGHT) / LOGO_WIDTH);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${LOGO_WIDTH} ${LOGO_HEIGHT}" aria-hidden="true">` +
    `<defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="${LOGO_HEIGHT}" gradientUnits="userSpaceOnUse">` +
    `<stop offset="0" stop-color="${AQUA}"/><stop offset="1" stop-color="${AZURE}"/></linearGradient></defs>` +
    `<path d="${LUNGS_PATH}" fill="url(#lg)" fill-rule="evenodd"/><path d="${RING_PATH}" fill="url(#lg)" fill-rule="evenodd"/></svg>`
  );
}

const CSS = `
@page { size: A4; margin: 13mm 12mm; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; color: #1b2227; font-size: 10pt; line-height: 1.4; }
.head { display: flex; align-items: center; gap: 14px; }
.brand { font-size: 7.5pt; letter-spacing: 0.16em; text-transform: uppercase; color: #5b6a73; }
.brand b { display: block; font-size: 9pt; letter-spacing: 0.1em; color: #1b2227; }
h1 { margin: 0; font-size: 19pt; line-height: 1.15; color: #11181c; }
.meta { margin-top: 3px; font-size: 9.5pt; color: #4a5a63; }
.meta b { color: #0b7285; }
.rule { height: 3px; margin: 12px 0 14px; border-radius: 2px; background: linear-gradient(90deg, ${AQUA}, ${AZURE}); }
.stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 0 0 6px; }
.stat { border: 1px solid #d5e1e7; border-radius: 8px; padding: 8px 10px; background: #f6fafb; break-inside: avoid; page-break-inside: avoid; }
.stat .l { font-size: 7.5pt; letter-spacing: 0.08em; text-transform: uppercase; color: #5b6a73; }
.stat .v { margin-top: 2px; font-size: 17pt; font-weight: 700; line-height: 1.15; color: #0b7285; }
.stat .s { font-size: 8pt; color: #5b6a73; }
.block { margin-top: 16px; }
h2 { margin: 0 0 2px; font-size: 11.5pt; color: #0b7285; break-after: avoid; page-break-after: avoid; }
.sub { margin: 0 0 6px; font-size: 8.5pt; color: #5b6a73; break-after: avoid; page-break-after: avoid; }
.bar { display: flex; align-items: center; gap: 10px; margin: 4px 0; break-inside: avoid; page-break-inside: avoid; }
.bar .n { flex: 0 0 38%; max-width: 38%; overflow-wrap: anywhere; }
.bar .t { flex: 1; height: 8px; border-radius: 4px; background: #e6edf1; overflow: hidden; }
.bar .f { height: 100%; border-radius: 4px; background: linear-gradient(90deg, ${AQUA}, ${AZURE}); }
.bar .c { flex: 0 0 74px; text-align: right; font-weight: 700; white-space: nowrap; }
.cols { display: flex; align-items: flex-end; gap: 3px; padding: 0 2px; border-bottom: 1px solid #b9c8d0; break-inside: avoid; page-break-inside: avoid; }
.col { flex: 1; min-width: 0; text-align: center; }
.col .w { height: 92px; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; }
.col .v { font-size: 6.5pt; color: #4a5a63; line-height: 1.2; }
.col .b { width: 100%; max-width: 20px; min-height: 1px; border-radius: 3px 3px 0 0; background: linear-gradient(180deg, ${AQUA}, ${AZURE}); }
.col.hi .b { background: #0b7285; }
.labels { display: flex; gap: 3px; padding: 2px 2px 0; }
.labels div { flex: 1; min-width: 0; text-align: center; font-size: 6.8pt; color: #4a5a63; white-space: nowrap; overflow: visible; }
table { width: 100%; border-collapse: collapse; font-size: 9pt; table-layout: fixed; }
thead { display: table-header-group; }
th { padding: 5px 7px; text-align: left; font-size: 7.5pt; letter-spacing: 0.06em; text-transform: uppercase; color: #3f5560; background: #eaf4f7; border-bottom: 1.5px solid ${AQUA}; }
td { padding: 5px 7px; border-bottom: 1px solid #e3eaee; vertical-align: top; overflow-wrap: anywhere; }
tr { break-inside: avoid; page-break-inside: avoid; }
tbody tr:nth-child(even) td { background: #fafcfd; }
tbody tr.warning td { background: #fff6e0; }
tbody tr.danger td { background: #fde8e8; }
tbody tr.total td { font-weight: 700; border-top: 1.5px solid ${AQUA}; border-bottom: 0; background: #f6fafb; }
.r { text-align: right; }
.c { text-align: center; }
.foot { margin-top: 22px; padding-top: 8px; border-top: 1px solid #d5e1e7; font-size: 7.5pt; color: #6b7a83; text-align: center; letter-spacing: 0.04em; }
`;

const alignClass = (column: TableColumn | undefined): string => (column?.align === 'right' ? ' class="r"' : column?.align === 'center' ? ' class="c"' : '');

function statsHtml(items: Extract<ReportBlock, { kind: 'stats' }>['items']): string {
  // Three tiles fill a row, and so do four; two or one are kept at the same width instead of stretching.
  const columns = Math.min(4, Math.max(2, items.length));
  const tiles = items
    .map(
      (item) =>
        `<div class="stat"><div class="l">${escapeHtml(item.label)}</div><div class="v">${escapeHtml(item.value)}</div>${
          item.sub ? `<div class="s">${escapeHtml(item.sub)}</div>` : ''
        }</div>`,
    )
    .join('');
  return `<div class="stats" style="grid-template-columns: repeat(${columns}, 1fr)">${tiles}</div>`;
}

function headingHtml(title: string, subtitle?: string): string {
  return `<h2>${escapeHtml(title)}</h2>${subtitle ? `<p class="sub">${escapeHtml(subtitle)}</p>` : ''}`;
}

function barsHtml(block: Extract<ReportBlock, { kind: 'bars' }>): string {
  const max = Math.max(1, ...block.rows.map((row) => row.value));
  const rows = block.rows
    .map((row) => {
      const width = row.value > 0 ? Math.max(2, Math.round((row.value / max) * 100)) : 0;
      return `<div class="bar"><div class="n">${escapeHtml(row.label)}</div><div class="t"><div class="f" style="width:${width}%"></div></div><div class="c">${escapeHtml(
        row.display ?? String(row.value),
      )}</div></div>`;
    })
    .join('');
  return `<div class="block">${headingHtml(block.title, block.subtitle)}${rows}</div>`;
}

function columnsHtml(block: Extract<ReportBlock, { kind: 'columns' }>): string {
  const max = Math.max(1, ...block.items.map((item) => item.value));
  const bars = block.items
    .map((item) => {
      const height = item.value > 0 ? Math.max(3, Math.round((item.value / max) * 62)) : 0;
      return `<div class="col${item.highlight ? ' hi' : ''}"><div class="w"><div class="v">${item.value > 0 ? item.value : ''}</div><div class="b" style="height:${height}px"></div></div></div>`;
    })
    .join('');
  const labels = block.items.map((item) => `<div>${item.showLabel ? escapeHtml(item.label) : '&nbsp;'}</div>`).join('');
  return `<div class="block" style="break-inside: avoid; page-break-inside: avoid">${headingHtml(block.title, block.subtitle)}<div class="cols">${bars}</div><div class="labels">${labels}</div></div>`;
}

function tableHtml(block: Extract<ReportBlock, { kind: 'table' }>): string {
  const total = block.columns.reduce((sum, column) => sum + (column.weight ?? 1), 0);
  const cols = block.columns.map((column) => `<col style="width:${(((column.weight ?? 1) / total) * 100).toFixed(2)}%">`).join('');
  const head = block.columns.map((column) => `<th${alignClass(column)}>${escapeHtml(column.label)}</th>`).join('');
  const body = block.rows
    .map(
      (row) =>
        `<tr${row.tone ? ` class="${row.tone}"` : ''}>${row.cells.map((cell, i) => `<td${alignClass(block.columns[i])}>${escapeHtml(cell)}</td>`).join('')}</tr>`,
    )
    .join('');
  // The totals are the last row of the table, not a <tfoot>: a browser repeats a footer at the bottom of every printed
  // page, which would show the total under a table that has not ended yet.
  const totalRow = block.foot ? `<tr class="total">${block.foot.map((cell, i) => `<td${alignClass(block.columns[i])}>${escapeHtml(cell)}</td>`).join('')}</tr>` : '';
  return `<div class="block">${headingHtml(block.title, block.subtitle)}<table><colgroup>${cols}</colgroup><thead><tr>${head}</tr></thead><tbody>${body}${totalRow}</tbody></table></div>`;
}

function blockHtml(block: ReportBlock): string {
  switch (block.kind) {
    case 'stats':
      return statsHtml(block.items);
    case 'bars':
      return barsHtml(block);
    case 'columns':
      return columnsHtml(block);
    case 'table':
      return tableHtml(block);
  }
}

/**
 * The whole report as one printable page (A4, light background so it prints cheaply). The Content-Security-Policy
 * switches off scripts and every outside address, so text from a patient record can never run anything or call out.
 */
export function renderReportHtml(doc: ReportDoc, generatedAt: number): string {
  const { brand, reports } = strings;
  return (
    `<!DOCTYPE html><html lang="sq"><head><meta charset="utf-8">` +
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">` +
    `<meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<title>${escapeHtml(doc.title)}</title><style>${CSS}</style></head><body>` +
    `<div class="head">${logoSvg(58)}<div><div class="brand"><b>${escapeHtml(brand.name)}</b>${escapeHtml(brand.byline.replace(/\s+/g, ' '))}</div></div></div>` +
    `<div class="rule"></div>` +
    `<h1>${escapeHtml(doc.title)}</h1>` +
    `<div class="meta"><b>${escapeHtml(doc.period)}</b>  ·  ${escapeHtml(reports.doc.generated(formatDateTime(generatedAt)))}</div>` +
    `<div style="height:12px"></div>` +
    doc.blocks.map(blockHtml).join('') +
    `<div class="foot">${escapeHtml(reports.doc.footer)}</div>` +
    `</body></html>`
  );
}
