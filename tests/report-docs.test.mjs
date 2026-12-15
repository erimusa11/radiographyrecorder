// Tests for the report documents (src/utils/reportDocs.ts) and the HTML behind the PDF (src/utils/reportHtml.ts).
// Not part of the app or its build. Run from the project folder:
//   node --import ./tests/register-ts.mjs tests/report-docs.test.mjs
import assert from 'node:assert';

const { buildDoctorsDoc, buildExamsDoc, buildOverviewDoc, buildPatientsDoc, buildRegisterDoc, buildStockDoc, fileSlug, inPeriod, periodTotals } =
  await import('@/utils/reportDocs');
const { buildReport } = await import('@/utils/reports');
const { renderReportHtml, escapeHtml } = await import('@/utils/reportHtml');
const { startOfDay, addDays } = await import('@/utils/dates');

let pass = 0;
let fail = 0;
function check(name, fn) {
  try {
    fn();
    pass++;
    console.log('PASS', name);
  } catch (e) {
    fail++;
    console.log('FAIL', name, '->', e.message);
  }
}

const at = (y, m, d, h = 9, min = 0) => new Date(y, m - 1, d, h, min).getTime();
let n = 0;
const rec = (when, f) => ({
  id: `r${++n}`,
  fullName: 'Test Person',
  idNumber: '',
  residence: '',
  age: 30,
  referringDoctor: '',
  examType: 'Gjoksi',
  filmType: '24 × 30 cm',
  examAt: when,
  createdAt: when,
  updatedAt: when,
  ...f,
});

const records = [
  rec(at(2026, 11, 3, 9, 15), { fullName: 'Arben Hoxha', idNumber: 'A1', residence: 'Tiranë', age: 45, referringDoctor: 'Dr. Gashi' }),
  rec(at(2026, 11, 3, 9, 40), { fullName: 'Elira Dervishi', idNumber: 'A2', residence: 'tirane', age: 8, referringDoctor: 'dr gashi', filmType: '18 × 24 cm' }),
  rec(at(2026, 11, 3, 11, 5), { fullName: 'Arben Hoxha', idNumber: 'A1', residence: 'Tiranë', age: 45, referringDoctor: 'Dr. Gashi', examType: 'Këmba' }),
  rec(at(2026, 11, 10, 14, 20), { fullName: 'Besa Leka', idNumber: 'A3', residence: '', age: 67, referringDoctor: '', examType: 'Kyçi', filmType: '18 × 24 cm' }),
  rec(at(2026, 10, 28, 10, 0), { fullName: 'Agim Rama', idNumber: 'A4', residence: 'Durrës', age: 33, referringDoctor: 'Dr. Hoxha' }),
  rec(at(2026, 3, 5, 16, 30), { fullName: '<script>alert(1)</script> & Co', idNumber: 'A5', residence: 'Vlorë', age: 21, referringDoctor: 'Dr. Hoxha' }),
  rec(at(2025, 12, 31, 23, 59), { fullName: 'Last Year', idNumber: 'A6' }),
];
const NOV = { year: 2026, month: 10, scope: 'month' };
const YEAR = { year: 2026, month: 10, scope: 'year' };
const find = (doc, kind, title) => doc.blocks.find((b) => b.kind === kind && (title === undefined || b.title === title));

check('inPeriod: a month, a year, and the year edge', () => {
  assert.strictEqual(inPeriod(records, NOV).length, 4);
  assert.strictEqual(inPeriod(records, YEAR).length, 6);
  assert.strictEqual(inPeriod(records, { year: 2026, month: 0, scope: 'month' }).length, 0);
  assert.deepStrictEqual(periodTotals(records, 2026, 10), { month: 4, year: 6 });
});

check('fileSlug: ASCII only, no spaces, capital first letter', () => {
  assert.strictEqual(fileSlug('Raporti sipas mjekut referues', 'Nëntor 2026'), 'Raporti-sipas-mjekut-referues-nentor-2026');
  assert.match(fileSlug('Përmbledhja e punës', 'Viti 2026'), /^[A-Za-z0-9-]+$/);
});

check('overview (month): totals, busiest day, daily columns, weekdays and hours', () => {
  const doc = buildOverviewDoc(records, NOV);
  assert.strictEqual(doc.empty, false);
  const stats = find(doc, 'stats').items;
  assert.deepStrictEqual(stats.map((s) => s.value), ['4', '2', '2', '3']);
  assert.strictEqual(stats[3].sub, '3 nëntor');
  const days = doc.blocks.find((b) => b.kind === 'columns');
  assert.strictEqual(days.items.length, 30);
  assert.strictEqual(days.items[2].value, 3);
  assert.strictEqual(days.items[9].value, 1);
  assert.deepStrictEqual(days.items.filter((i) => i.showLabel).map((i) => i.label), ['1', '5', '10', '15', '20', '25', '30']);
  const weekdays = find(doc, 'bars', 'Sipas ditëve të javës');
  assert.strictEqual(weekdays.rows.length, 7);
  assert.strictEqual(weekdays.rows.find((r) => r.label === 'Martë').value, 4);
  const hours = find(doc, 'bars', 'Sipas orës së ditës');
  assert.deepStrictEqual(hours.rows.map((r) => r.value), [2, 0, 1, 0, 0, 1]);
  assert.strictEqual(hours.rows[0].label, '09:00 – 10:00');
  assert.strictEqual(hours.rows[0].display, '2  ·  50%');
});

check('overview (year): twelve month columns, the chosen month lit', () => {
  const doc = buildOverviewDoc(records, YEAR);
  const months = doc.blocks.find((b) => b.kind === 'columns');
  assert.strictEqual(months.items.length, 12);
  assert.deepStrictEqual([months.items[2].value, months.items[9].value, months.items[10].value], [1, 1, 4]);
  assert.deepStrictEqual(months.items.filter((i) => i.highlight).map((i) => i.label), ['Nën']);
  assert.ok(months.items.every((i) => i.showLabel));
});

check('exams: bars sorted with shares, combos, total row', () => {
  const doc = buildExamsDoc(records, NOV);
  const exams = find(doc, 'bars', 'Llojet e ekzaminimeve');
  assert.deepStrictEqual(exams.rows.map((r) => [r.label, r.value, r.display]), [
    ['Gjoksi', 2, '2  ·  50%'],
    ['Këmba', 1, '1  ·  25%'],
    ['Kyçi', 1, '1  ·  25%'],
  ]);
  const films = find(doc, 'bars', 'Filmat e përdorur');
  assert.deepStrictEqual(films.rows.map((r) => [r.label, r.value]), [['18 × 24 cm', 2], ['24 × 30 cm', 2]]);
  const combos = doc.blocks.find((b) => b.kind === 'table');
  assert.strictEqual(combos.rows.length, 4);
  assert.deepStrictEqual(combos.foot, ['Gjithsej', '', '4', '100%']);
  assert.ok(combos.rows.every((r) => r.cells.length === combos.columns.length));
});

check('a tiny share is written "<1%", never 0%', () => {
  const many = Array.from({ length: 300 }, (_, i) => rec(at(2026, 11, 1 + (i % 28), 9, 0), { examType: i === 0 ? 'Rrallë' : 'Gjoksi' }));
  const exams = find(buildExamsDoc(many, NOV), 'bars', 'Llojet e ekzaminimeve');
  assert.strictEqual(exams.rows.at(-1).display, '1  ·  <1%');
});

check('patients: distinct people, repeat visits, average age, age groups, places', () => {
  const doc = buildPatientsDoc(records, NOV);
  const stats = find(doc, 'stats').items;
  assert.deepStrictEqual(stats.map((s) => s.value), ['4', '3', '41,3', '1']);
  const ages = find(doc, 'bars', 'Sipas moshës');
  assert.deepStrictEqual(ages.rows.map((r) => r.value), [1, 0, 0, 2, 1]);
  const places = find(doc, 'bars', 'Sipas vendbanimit');
  assert.deepStrictEqual(places.rows.map((r) => [r.label, r.value]), [['Tiranë', 3], ['Pa vendbanim', 1]]);
});

check('patients: places beyond the top eight are put together', () => {
  const list = Array.from({ length: 12 }, (_, i) => rec(at(2026, 11, 2, 8, i), { residence: `Qyteti ${String.fromCharCode(65 + i)}`, idNumber: `P${i}` }));
  const places = find(buildPatientsDoc(list, NOV), 'bars', 'Sipas vendbanimit');
  assert.strictEqual(places.rows.length, 9);
  assert.deepStrictEqual([places.rows.at(-1).label, places.rows.at(-1).value], ['Të tjera', 4]);
});

check('register: rows in time order, numbered, matching phone and print views', () => {
  const doc = buildRegisterDoc(records, startOfDay(at(2026, 11, 3)));
  assert.strictEqual(doc.period, 'E martë, 3 nëntor 2026');
  assert.strictEqual(doc.fileName, 'Regjistri-2026-11-03');
  const table = doc.blocks.find((b) => b.kind === 'table');
  assert.deepStrictEqual(table.rows.map((r) => r.cells.slice(0, 3)), [
    ['1', '09:15', 'Arben Hoxha'],
    ['2', '09:40', 'Elira Dervishi'],
    ['3', '11:05', 'Arben Hoxha'],
  ]);
  assert.ok(table.rows.every((r) => r.cells.length === table.columns.length && r.title && r.lead));
  assert.strictEqual(table.rows[1].meta, '8 vjeç  ·  Gjoksi  ·  18 × 24 cm  ·  Mjeku: dr gashi');
  const stats = find(doc, 'stats').items;
  assert.deepStrictEqual(stats.map((s) => s.value), ['3', '2', '09:15 – 11:05']);
});

check('register: a day with nothing is empty; the next midnight is not part of the day', () => {
  assert.strictEqual(buildRegisterDoc(records, startOfDay(at(2026, 11, 4))).empty, true);
  const edge = [rec(at(2026, 11, 4, 0, 0), {}), rec(addDays(startOfDay(at(2026, 11, 3)), 1) - 1, {})];
  const doc = buildRegisterDoc(edge, startOfDay(at(2026, 11, 3)));
  assert.strictEqual(doc.blocks.find((b) => b.kind === 'table').rows.length, 1);
});

check('stock: what ran out first, then what is low, tones, counts', () => {
  const stock = [
    { id: 's1', name: 'Doreza', quantity: 50, unit: 'copë', minQuantity: 10, createdAt: 1, updatedAt: 1 },
    { id: 's2', name: 'Kontrast', quantity: 3, unit: 'kuti', minQuantity: 5, createdAt: 1, updatedAt: 1 },
    { id: 's3', name: 'Filma 24 × 30', quantity: 0, unit: 'kuti', minQuantity: 5, createdAt: 1, updatedAt: 1 },
  ];
  const buy = [
    { id: 'b1', name: 'Kontrast', quantity: 2, unit: 'kuti', done: false, createdAt: 2, updatedAt: 2 },
    { id: 'b2', name: 'Doreza', quantity: 1, unit: '', done: true, createdAt: 1, updatedAt: 3 },
  ];
  const doc = buildStockDoc(stock, buy, at(2026, 12, 15, 10, 0));
  assert.strictEqual(doc.fileName, 'Stoku-2026-12-15');
  assert.deepStrictEqual(find(doc, 'stats').items.map((s) => s.value), ['3', '1', '1', '1']);
  const [products, lines] = doc.blocks.filter((b) => b.kind === 'table');
  assert.deepStrictEqual(products.rows.map((r) => [r.title, r.tone]), [['Filma 24 × 30', 'danger'], ['Kontrast', 'warning'], ['Doreza', undefined]]);
  assert.deepStrictEqual(products.rows[0].cells, ['Filma 24 × 30', '0', 'kuti', '5', 'Mbaroi']);
  assert.deepStrictEqual(lines.rows.map((r) => r.cells.at(-1)), ['Për t’u blerë', 'Blerë']);
  assert.strictEqual(buildStockDoc([], [], 0).empty, true);
});

check('doctors: one doctor under one spelling, "no doctor" last, a table per doctor', () => {
  const report = buildReport(records, 2026, 10);
  const doc = buildDoctorsDoc(report, NOV);
  const ranking = find(doc, 'bars', 'Mjekët referues');
  assert.deepStrictEqual(ranking.rows.map((r) => [r.label, r.value]), [['Dr. Gashi', 3], ['Pa mjek referues', 1]]);
  assert.strictEqual(find(doc, 'stats').items[1].value, '1');
  const tables = doc.blocks.filter((b) => b.kind === 'table');
  assert.deepStrictEqual(tables.map((t) => t.title), ['Dr. Gashi', 'Pa mjek referues']);
  assert.deepStrictEqual(tables[0].foot, ['Gjithsej', '', '3']);
  assert.strictEqual(buildDoctorsDoc(buildReport(records, 2026, 0), { year: 2026, month: 0, scope: 'month' }).empty, true);
});

check('HTML: a full page, escaped text, no scripts, locked-down policy', () => {
  const doc = buildRegisterDoc(records, startOfDay(at(2026, 3, 5)));
  const html = renderReportHtml(doc, at(2026, 12, 15, 10, 42));
  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.ok(html.includes("default-src 'none'"));
  assert.ok(!/<script/i.test(html), 'a name must never become a script tag');
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt; &amp; Co'));
  assert.ok(html.includes('Krijuar më 15 dhjetor 2026 · 10:42'));
  assert.ok(html.includes('Regjistri ditor i pacientëve'));
  assert.ok(html.includes('<svg'), 'the logo is drawn inline');
  assert.strictEqual(escapeHtml(`a"b'c<d>&`), 'a&quot;b&#39;c&lt;d&gt;&amp;');
});

check('HTML: every kind of report renders every kind of block', () => {
  const docs = [
    buildOverviewDoc(records, NOV),
    buildExamsDoc(records, YEAR),
    buildPatientsDoc(records, NOV),
    buildDoctorsDoc(buildReport(records, 2026, 10), YEAR),
    buildRegisterDoc(records, startOfDay(at(2026, 11, 3))),
  ];
  for (const doc of docs) {
    const html = renderReportHtml(doc, 0);
    assert.ok(html.includes('</html>'));
    for (const block of doc.blocks) {
      const marker = { stats: 'class="stats"', bars: 'class="bar"', columns: 'class="cols"', table: '<table>' }[block.kind];
      assert.ok(html.includes(marker), `${doc.kind}: ${block.kind}`);
    }
  }
});

check('HTML: a table total is its last row, never a footer a printer would repeat on every page', () => {
  const html = renderReportHtml(buildExamsDoc(records, YEAR), 0);
  assert.ok(!html.includes('<tfoot'), 'no <tfoot>');
  const tables = html.split('<table>').slice(1);
  const withTotal = tables.filter((table) => table.includes('class="total"'));
  assert.ok(withTotal.length >= 1, 'the combinations table has its total');
  for (const table of withTotal) {
    const body = table.slice(table.indexOf('<tbody>'), table.indexOf('</tbody>'));
    assert.ok(body.lastIndexOf('<tr class="total">') > body.lastIndexOf('<tr>'), 'the total comes after every ordinary row');
    assert.equal(body.split('<tr class="total">').length - 1, 1, 'and there is one of them');
  }
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
