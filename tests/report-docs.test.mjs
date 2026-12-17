// Tests for the report documents (src/utils/reportDocs.ts) and the HTML behind the PDF (src/utils/reportHtml.ts).
// Not part of the app or its build. Run from the project folder:
//   node --import ./tests/register-ts.mjs tests/report-docs.test.mjs
import assert from 'node:assert';

const {
  buildCategoriesDoc,
  buildDoctorsDoc,
  buildExamsDoc,
  buildOverviewDoc,
  buildPatientsDoc,
  buildRegisterDoc,
  buildStockDoc,
  fileSlug,
  inCategory,
  inPeriod,
  periodTotals,
  withCategory,
} = await import('@/utils/reportDocs');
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

// Records with the category (me rekomandim / pa rekomandim / me faturë): some saved before it existed, one with a junk value.
const catRecords = [
  rec(at(2026, 11, 3, 9, 0), { fullName: 'Ana Ndreu', visitType: 'referral' }),
  rec(at(2026, 11, 3, 10, 0), { fullName: 'Besnik Cani', visitType: 'referral' }),
  rec(at(2026, 11, 3, 11, 0), { fullName: 'Dritan Gjoni', visitType: 'invoice' }),
  rec(at(2026, 11, 10, 9, 0), { fullName: 'Edlira Pema', visitType: 'noReferral' }),
  rec(at(2026, 11, 10, 10, 0), { fullName: 'Fatmir Zeka', visitType: 'invoice' }),
  rec(at(2026, 11, 10, 11, 0), { fullName: 'Gentiana Koci' }),
  rec(at(2026, 11, 12, 9, 0), { fullName: 'Hana Lika', visitType: 'bogus' }),
  rec(at(2026, 10, 5, 9, 0), { fullName: 'Ilir Mema', visitType: 'invoice' }),
  rec(at(2026, 3, 5, 9, 0), { fullName: 'Jeta Nika', visitType: 'noReferral' }),
  rec(at(2025, 12, 31, 23, 0), { fullName: 'Kujtim Osja', visitType: 'referral' }),
];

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
  assert.ok(hours.rows.every((r) => !('display' in r)), 'bars carry the real count only, no percentage');
});

check('overview (year): twelve month columns, the chosen month lit', () => {
  const doc = buildOverviewDoc(records, YEAR);
  const months = doc.blocks.find((b) => b.kind === 'columns');
  assert.strictEqual(months.items.length, 12);
  assert.deepStrictEqual([months.items[2].value, months.items[9].value, months.items[10].value], [1, 1, 4]);
  assert.deepStrictEqual(months.items.filter((i) => i.highlight).map((i) => i.label), ['Nën']);
  assert.ok(months.items.every((i) => i.showLabel));
});

check('exams: bars sorted by count, combos, total row', () => {
  const doc = buildExamsDoc(records, NOV);
  const exams = find(doc, 'bars', 'Llojet e ekzaminimeve');
  assert.deepStrictEqual(exams.rows.map((r) => [r.label, r.value]), [
    ['Gjoksi', 2],
    ['Këmba', 1],
    ['Kyçi', 1],
  ]);
  const films = find(doc, 'bars', 'Filmat e përdorur');
  assert.deepStrictEqual(films.rows.map((r) => [r.label, r.value]), [['18 × 24 cm', 2], ['24 × 30 cm', 2]]);
  const combos = doc.blocks.find((b) => b.kind === 'table');
  assert.strictEqual(combos.rows.length, 4);
  assert.deepStrictEqual(combos.foot, ['Gjithsej', '', '4']);
  assert.deepStrictEqual(combos.columns.map((c) => c.label), ['Ekzaminimi', 'Filmi', 'Numri']);
  assert.ok(combos.rows.every((r) => r.cells.length === combos.columns.length));
});

check('no report shows a percentage anywhere: only real counts', () => {
  const many = Array.from({ length: 300 }, (_, i) => rec(at(2026, 11, 1 + (i % 28), 9, 0), { examType: i === 0 ? 'Rrallë' : 'Gjoksi' }));
  const exams = find(buildExamsDoc(many, NOV), 'bars', 'Llojet e ekzaminimeve');
  assert.deepStrictEqual(exams.rows.map((r) => [r.label, r.value]), [['Gjoksi', 299], ['Rrallë', 1]]);
});

check('no report shows a percentage anywhere: the data of every report holds real counts only', () => {
  const docs = [
    buildOverviewDoc(records, NOV),
    buildOverviewDoc(records, YEAR),
    buildExamsDoc(records, NOV),
    buildPatientsDoc(records, NOV),
    buildCategoriesDoc(catRecords, NOV),
    buildCategoriesDoc(catRecords, YEAR),
    buildDoctorsDoc(buildReport(records, 2026, 10), NOV),
    buildRegisterDoc(catRecords, startOfDay(at(2026, 11, 10))),
  ];
  for (const doc of docs) {
    assert.ok(!doc.empty, doc.kind + ' has data to look at');
    assert.ok(!JSON.stringify(doc).includes('%'), 'a percent sign was found in the ' + doc.kind + ' report');
  }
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

check('categories (month): counts, a table by day with a total row, "Pa caktuar" because some have none', () => {
  const doc = buildCategoriesDoc(catRecords, NOV);
  assert.strictEqual(doc.empty, false);
  assert.strictEqual(doc.fileName, 'Raporti-sipas-kategorise-nentor-2026');
  const stats = find(doc, 'stats').items;
  assert.deepStrictEqual(stats.map((s) => [s.label, s.value, s.sub]), [
    ['Ekzaminime', '7', undefined],
    ['Me rekomandim', '2', undefined],
    ['Pa rekomandim', '1', undefined],
    ['Me faturë', '2', undefined],
  ]);
  const bars = find(doc, 'bars', 'Sipas kategorisë');
  assert.deepStrictEqual(bars.rows.map((r) => [r.label, r.value]), [['Me rekomandim', 2], ['Pa rekomandim', 1], ['Me faturë', 2], ['Pa caktuar', 2]]);
  const table = find(doc, 'table', 'Kategoritë sipas ditëve');
  assert.deepStrictEqual(table.columns.map((c) => c.label), ['Dita', 'Me rekomandim', 'Pa rekomandim', 'Me faturë', 'Pa caktuar', 'Gjithsej']);
  assert.deepStrictEqual(table.rows.map((r) => r.cells), [
    ['3 nëntor', '2', '0', '1', '0', '3'],
    ['10 nëntor', '0', '1', '1', '1', '3'],
    ['12 nëntor', '0', '0', '0', '1', '1'],
  ]);
  assert.deepStrictEqual(table.foot, ['Gjithsej', '2', '1', '2', '2', '7']);
  assert.ok(table.rows.every((r) => r.cells.length === table.columns.length && r.title && r.lead));
  assert.strictEqual(table.foot.length, table.columns.length);
  assert.strictEqual(table.rows[1].meta, 'Pa rekomandim 1  ·  Me faturë 1  ·  Pa caktuar 1', 'a name and its number never split across lines');
  assert.strictEqual(table.rows[1].meta.replace(/ /g, ' '), 'Pa rekomandim 1  ·  Me faturë 1  ·  Pa caktuar 1');
});

check('categories: a history where every record has a category shows just the three, and a bogus value counts as none', () => {
  const clean = catRecords.filter((r) => r.visitType === 'referral' || r.visitType === 'invoice' || r.visitType === 'noReferral');
  const doc = buildCategoriesDoc(clean, NOV);
  const table = find(doc, 'table');
  assert.deepStrictEqual(table.columns.map((c) => c.label), ['Dita', 'Me rekomandim', 'Pa rekomandim', 'Me faturë', 'Gjithsej']);
  assert.deepStrictEqual(find(doc, 'bars').rows.map((r) => r.label), ['Me rekomandim', 'Pa rekomandim', 'Me faturë']);
  assert.deepStrictEqual(table.foot, ['Gjithsej', '2', '1', '2', '5']);
  const junk = buildCategoriesDoc([rec(at(2026, 11, 2), { visitType: 'bogus' })], NOV);
  assert.deepStrictEqual(find(junk, 'stats').items.map((s) => s.value), ['1', '0', '0', '0']);
  assert.deepStrictEqual(find(junk, 'bars').rows.map((r) => [r.label, r.value]).at(-1), ['Pa caktuar', 1]);
});

check('categories (year): month by month, only months that have exams, in calendar order', () => {
  const doc = buildCategoriesDoc(catRecords, YEAR);
  const table = find(doc, 'table', 'Kategoritë sipas muajve');
  assert.strictEqual(table.columns[0].label, 'Muaji');
  assert.deepStrictEqual(table.rows.map((r) => r.cells), [
    ['Mars', '0', '1', '0', '0', '1'],
    ['Tetor', '0', '0', '1', '0', '1'],
    ['Nëntor', '2', '1', '2', '2', '7'],
  ]);
  assert.deepStrictEqual(table.foot, ['Gjithsej', '2', '2', '3', '2', '9']);
  assert.deepStrictEqual(find(doc, 'stats').items.map((s) => s.value), ['9', '2', '2', '3']);
});

check('categories: a period with no exams is empty, and last year is not counted', () => {
  assert.strictEqual(buildCategoriesDoc(catRecords, { year: 2026, month: 0, scope: 'month' }).empty, true);
  assert.strictEqual(buildCategoriesDoc([], YEAR).empty, true);
  assert.strictEqual(find(buildCategoriesDoc(catRecords, YEAR), 'stats').items[0].value, '9');
});

check('inCategory: one category, or everything when none is chosen; a record with none never matches a category', () => {
  assert.strictEqual(inCategory(catRecords, null).length, catRecords.length);
  assert.deepStrictEqual(inCategory(catRecords, 'invoice').map((r) => r.fullName), ['Dritan Gjoni', 'Fatmir Zeka', 'Ilir Mema']);
  assert.deepStrictEqual(inCategory(catRecords, 'noReferral').map((r) => r.fullName), ['Edlira Pema', 'Jeta Nika']);
  assert.strictEqual(inCategory(catRecords, 'referral').length, 3);
  assert.ok(!inCategory(catRecords, 'referral').some((r) => r.fullName === 'Gentiana Koci' || r.fullName === 'Hana Lika'));
});

check('a category narrows every report, and the numbers agree with the plain count', () => {
  const invoice = inCategory(catRecords, 'invoice');
  assert.deepStrictEqual(periodTotals(invoice, 2026, 10), { month: 2, year: 3 });
  assert.deepStrictEqual(find(buildOverviewDoc(invoice, NOV), 'stats').items.map((s) => s.value).slice(0, 2), ['2', '2']);
  assert.strictEqual(find(buildExamsDoc(invoice, NOV), 'stats').items[0].value, '2');
  assert.strictEqual(find(buildPatientsDoc(invoice, YEAR), 'stats').items[0].value, '3');
  assert.strictEqual(buildRegisterDoc(invoice, startOfDay(at(2026, 11, 10))).blocks.find((b) => b.kind === 'table').rows.length, 1);
  assert.strictEqual(buildRegisterDoc(inCategory(catRecords, 'referral'), startOfDay(at(2026, 11, 10))).empty, true);
  assert.strictEqual(buildExamsDoc(inCategory(catRecords, 'noReferral'), NOV).empty, false);
  assert.strictEqual(buildExamsDoc(inCategory(catRecords, 'noReferral'), { year: 2026, month: 0, scope: 'month' }).empty, true);
});

check('withCategory: the title line and the file name say which category; with none the report is left alone', () => {
  const doc = buildRegisterDoc(catRecords, startOfDay(at(2026, 11, 10)));
  assert.strictEqual(withCategory(doc, null), doc);
  const filtered = withCategory(doc, 'invoice');
  assert.strictEqual(filtered.period, 'E martë, 10 nëntor 2026  ·  Me faturë');
  assert.strictEqual(filtered.fileName, 'Regjistri-2026-11-10-me-fature');
  assert.match(filtered.fileName, /^[A-Za-z0-9-]+$/);
  assert.strictEqual(doc.fileName, 'Regjistri-2026-11-10', 'the report it came from is not changed');
  assert.strictEqual(withCategory(buildExamsDoc(catRecords, NOV), 'noReferral').fileName, 'Ekzaminimet-dhe-filmat-nentor-2026-pa-rekomandim');
  assert.strictEqual(withCategory(buildOverviewDoc(catRecords, YEAR), 'referral').fileName, 'Permbledhja-e-punes-viti-2026-me-rekomandim');
});

check('register: the category is a column, a word on the phone card, and a dash when there is none', () => {
  const doc = buildRegisterDoc(catRecords, startOfDay(at(2026, 11, 10)));
  const table = doc.blocks.find((b) => b.kind === 'table');
  assert.strictEqual(table.columns.at(-1).label, 'Kategoria');
  assert.deepStrictEqual(table.rows.map((r) => r.cells.at(-1)), ['Pa rekomandim', 'Me faturë', '–']);
  assert.ok(table.rows.every((r) => r.cells.length === table.columns.length));
  assert.ok(table.rows[0].meta.endsWith('  ·  Pa rekomandim'));
  assert.ok(!table.rows[2].meta.endsWith('·'), 'no dangling separator for a record with no category');
  assert.ok(!table.rows[2].meta.includes('Pa caktuar'));
});

check('register: a record saved before the category existed reads exactly as it always did', () => {
  const doc = buildRegisterDoc(records, startOfDay(at(2026, 11, 3)));
  const table = doc.blocks.find((b) => b.kind === 'table');
  assert.deepStrictEqual(table.rows.map((r) => r.cells.at(-1)), ['–', '–', '–']);
  assert.strictEqual(table.rows[1].meta, '8 vjeç  ·  Gjoksi  ·  18 × 24 cm  ·  Mjeku: dr gashi');
});

check('HTML: the category report and a filtered report say so on the page', () => {
  const html = renderReportHtml(buildCategoriesDoc(catRecords, NOV), at(2026, 12, 15, 10, 42));
  assert.ok(html.includes('Raporti sipas kategorisë'));
  assert.ok(html.includes('Pa caktuar') && html.includes('Me faturë') && html.includes('Me rekomandim') && html.includes('Pa rekomandim'));
  const filtered = renderReportHtml(withCategory(buildExamsDoc(inCategory(catRecords, 'invoice'), NOV), 'invoice'), 0);
  assert.ok(filtered.includes('<b>Nëntor 2026  ·  Me faturë</b>'));
  const register = renderReportHtml(buildRegisterDoc(catRecords, startOfDay(at(2026, 11, 10))), 0);
  assert.ok(register.includes('<th>Kategoria</th>') && register.includes('<td>Me faturë</td>') && register.includes('<td>–</td>'));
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
  // No summary list of all the doctors: after the tiles the page goes straight to one table per doctor.
  assert.strictEqual(find(doc, 'bars', 'Mjekët referues'), undefined, 'the summary list of all doctors is gone');
  assert.deepStrictEqual(doc.blocks.slice(0, 3).map((b) => b.kind), ['stats', 'table', 'table']);
  assert.deepStrictEqual(find(doc, 'stats').items.map((i) => [i.label, i.value]), [['Dërgesa', '4'], ['Mjekë që kanë dërguar', '1']]);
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
    buildCategoriesDoc(records, NOV),
    buildCategoriesDoc(catRecords, YEAR),
    buildDoctorsDoc(buildReport(records, 2026, 10), YEAR),
    buildRegisterDoc(records, startOfDay(at(2026, 11, 3))),
  ];
  for (const doc of docs) {
    const html = renderReportHtml(doc, 0);
    assert.ok(html.includes('</html>'));
    for (const block of doc.blocks) {
      // The PDF has no charts: a ranking and a column chart are both printed as plain tables of numbers.
      const marker = { stats: 'class="stats"', bars: '<table class="list">', columns: '<table class="grid">', table: '<table>' }[block.kind];
      assert.ok(html.includes(marker), `${doc.kind}: ${block.kind}`);
    }
  }
});

check('HTML: no bars and no charts anywhere in a PDF, and the page is A4', () => {
  const docs = [
    buildOverviewDoc(records, NOV),
    buildOverviewDoc(records, YEAR),
    buildExamsDoc(records, YEAR),
    buildPatientsDoc(records, NOV),
    buildCategoriesDoc(catRecords, NOV),
    buildDoctorsDoc(buildReport(records, 2026, 10), YEAR),
    buildRegisterDoc(records, startOfDay(at(2026, 11, 3))),
    buildStockDoc([], [], at(2026, 12, 15)),
  ];
  for (const doc of docs) {
    const html = renderReportHtml(doc, 0);
    assert.ok(!/class="(bar|cols|col|labels|t|f|w|b)\b/.test(html), `${doc.kind}: no bar or chart markup`);
    assert.ok(!/linear-gradient\(180deg|\.bar|\.cols/.test(html), `${doc.kind}: no bar or chart styling`);
    assert.ok(html.includes('@page { size: A4;'), `${doc.kind}: A4`);
  }
  // Every number of the overview's columns is still printed, as a table of day (or month) and count.
  const days = renderReportHtml(buildOverviewDoc(records, NOV), 0);
  assert.ok(days.includes('<th>Dita</th><th class="r">Numri</th>'));
  assert.equal(days.split('<table class="grid">')[1].split('</table>')[0].split('<tr>').length - 1, 1 + 10, 'a head row and ten lines for 30 days in three parts');
  const months = renderReportHtml(buildOverviewDoc(records, YEAR), 0);
  assert.ok(months.includes('<th>Muaji</th><th class="r">Numri</th>'));
  assert.ok(months.includes('<td class=" hi">Nën</td><td class="r hi">'), 'the chosen month is marked');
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
