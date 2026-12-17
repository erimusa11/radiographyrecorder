// Tests for how a film type is tied to a stock product (src/utils/filmStock.ts) and for the stock arithmetic (src/utils/stockMoves.ts).
// Not part of the app or its build. Run from the project folder:
//   node --import ./tests/register-ts.mjs tests/film-stock.test.mjs
import assert from 'node:assert';

const { parseFilm, matchFilm, countsInPacks } = await import('@/utils/filmStock');
const { planMove, planCatchUp, allocate } = await import('@/utils/stockMoves');
const { MAX_QUANTITY } = await import('@/utils/stock');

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

const item = (id, name, quantity = 50, unit = 'copë', createdAt = 1000) => ({ id, name, quantity, unit, minQuantity: 0, createdAt, updatedAt: createdAt });
const record = (id, filmType, createdAt) => ({
  id,
  fullName: 'Test Person',
  idNumber: '',
  residence: '',
  age: 30,
  referringDoctor: '',
  examType: 'Gjoksi',
  filmType,
  examAt: createdAt,
  createdAt,
  updatedAt: createdAt,
});

// ───────────────────────────────────────── reading a film type

check('a size is read however it is written, with the smaller side first', () => {
  for (const text of ['13 x 18 cm', '13 x 18', '13×18', '13X18', '13*18 cm', '18 × 13', ' 18x13cm ', 'Film 13 × 18 cm']) {
    assert.deepStrictEqual(parseFilm(text), { key: '13x18', count: 1, sized: true }, text);
  }
  assert.deepStrictEqual(parseFilm('35 × 43 cm'), { key: '35x43', count: 1, sized: true });
  assert.deepStrictEqual(parseFilm('13,5 x 18'), { key: '13.5x18', count: 1, sized: true });
});

check('"2× [13×18]" is two sheets of 13x18, but "13 x 18" is just a size', () => {
  for (const text of ['2× [13×18]', '2x13x18', '2 x (13 x 18)', '2 × 13×18 cm']) {
    assert.deepStrictEqual(parseFilm(text), { key: '13x18', count: 2, sized: true }, text);
  }
  assert.strictEqual(parseFilm('3 × 24 × 30 cm').count, 3);
  assert.strictEqual(parseFilm('13 x 18 x 24').count, 1, 'a two-digit number first is a side, not a count');
  assert.strictEqual(parseFilm('13 x 18 cm').count, 1);
});

check('a film with no size is told by its name; nothing to go by gives null', () => {
  assert.deepStrictEqual(parseFilm('Dental'), { key: 'dental', count: 1, sized: false });
  assert.deepStrictEqual(parseFilm('  Panoramik  '), { key: 'panoramik', count: 1, sized: false });
  assert.strictEqual(parseFilm(''), null);
  assert.strictEqual(parseFilm('   '), null);
  assert.strictEqual(parseFilm('—'), null);
});

// ───────────────────────────────────────── the amount field of the record form

const { splitFilmAmount, withFilmAmount, combineFilm, MAX_FILM_AMOUNT } = await import('@/utils/filmStock');

check('a film type is split into the film and the sheets in front of it', () => {
  assert.deepStrictEqual(splitFilmAmount('18 × 24 cm'), { film: '18 × 24 cm', amount: 1 });
  assert.deepStrictEqual(splitFilmAmount('2x [18 × 24] cm'), { film: '18 × 24 cm', amount: 2 }, 'what the owner typed by hand until now');
  assert.deepStrictEqual(splitFilmAmount('2× [13×18]'), { film: '13×18', amount: 2 });
  assert.deepStrictEqual(splitFilmAmount('3 x (24 x 30)'), { film: '24 x 30', amount: 3 });
  assert.deepStrictEqual(splitFilmAmount('2x13x18'), { film: '13x18', amount: 2 });
  assert.deepStrictEqual(splitFilmAmount('2× 18 × 24 cm'), { film: '18 × 24 cm', amount: 2 });
  assert.deepStrictEqual(splitFilmAmount('5 × 7 cm'), { film: '5 × 7 cm', amount: 1 }, 'a size written with a 1-digit side is a size, not 5 sheets');
  assert.deepStrictEqual(splitFilmAmount('13 x 18 x 24'), { film: '13 x 18 x 24', amount: 1 });
  assert.deepStrictEqual(splitFilmAmount('3× Digital'), { film: 'Digital', amount: 3 });
  assert.deepStrictEqual(splitFilmAmount('Digital'), { film: 'Digital', amount: 1 });
  assert.deepStrictEqual(splitFilmAmount(''), { film: '', amount: 1 });
});

check('the amount is written in front of the film, and nothing is written for one sheet', () => {
  assert.strictEqual(withFilmAmount('18 × 24 cm', 1), '18 × 24 cm');
  assert.strictEqual(withFilmAmount('18 × 24 cm', 2), '2× 18 × 24 cm');
  assert.strictEqual(withFilmAmount('', 2), '', 'no film, nothing to write');
  assert.strictEqual(combineFilm('18 × 24 cm', 3), '3× 18 × 24 cm');
  assert.strictEqual(combineFilm('2x [18 × 24] cm', 1), '2× 18 × 24 cm', 'an old choice is tidied');
  assert.strictEqual(combineFilm('2x [18 × 24] cm', 2), '4× 18 × 24 cm', 'a 2 typed in front and an amount of 2 add up to 4 sheets');
  assert.strictEqual(combineFilm('', 2), '');
  assert.strictEqual(MAX_FILM_AMOUNT, 9);
});

check('what the form saves is read back as the same film and the same number of sheets', () => {
  for (const [film, amount] of [['18 × 24 cm', 2], ['13×18', 9], ['24 x 30 cm', 1], ['Digital', 4]]) {
    const saved = withFilmAmount(film, amount);
    assert.deepStrictEqual(splitFilmAmount(saved), { film, amount }, saved);
    assert.strictEqual(parseFilm(saved).count, amount, saved);
  }
});

check('the stock takes as many sheets as the amount says, from the product of that size', () => {
  const shelf = [item('a', 'Filma 13×18'), item('b', 'Filma 18×24'), item('c', 'Kontrast', 10, 'shishe')];
  const match = matchFilm('3× 18 × 24 cm', shelf);
  assert.strictEqual(match.status, 'found');
  assert.strictEqual(match.item.id, 'b');
  assert.strictEqual(match.count, 3);
  assert.strictEqual(matchFilm(withFilmAmount('Kontrast', 2), shelf).status, 'found', 'a film told by its name also keeps its amount');
});

check('units counted in boxes are told apart from pieces', () => {
  for (const unit of ['kuti', 'Kuti', 'kuti (100 copë)', 'pako', 'paketë', 'box', 'karton', 'rrotull', 'roll', 'rol', 'rolë', 'Role', 'rolls']) {
    assert.ok(countsInPacks(unit), unit);
  }
  for (const unit of ['copë', 'fletë', 'film', '', 'pcs', 'litra']) assert.ok(!countsInPacks(unit), unit);
});

// ───────────────────────────────────────── finding the product

const shelf = [item('a', 'Filma 13×18'), item('b', 'Filma 18×24'), item('c', 'Kontrast', 10, 'shishe'), item('d', 'Doreza', 5, 'kuti')];

check('a film finds the product that carries its size', () => {
  for (const text of ['13 x 18 cm', '13 x 18', '18x13', '13×18']) {
    const match = matchFilm(text, shelf);
    assert.strictEqual(match.status, 'found', text);
    assert.strictEqual(match.item.id, 'a');
    assert.strictEqual(match.count, 1);
  }
  assert.strictEqual(matchFilm('18 × 24 cm', shelf).item.id, 'b');
});

check('"2× [13×18]" takes two sheets from the same product', () => {
  const match = matchFilm('2× [13×18]', shelf);
  assert.strictEqual(match.status, 'found');
  assert.strictEqual(match.item.id, 'a');
  assert.strictEqual(match.count, 2);
});

check('a size with no product, or no film at all, matches nothing', () => {
  assert.deepStrictEqual(matchFilm('30 x 40 cm', shelf), { status: 'none', sized: true });
  assert.deepStrictEqual(matchFilm('Dental', shelf), { status: 'none', sized: false });
  assert.deepStrictEqual(matchFilm('', shelf), { status: 'none', sized: false });
  assert.deepStrictEqual(matchFilm('13 x 18 cm', []), { status: 'none', sized: true });
});

check('a film with no size matches a product of the same name', () => {
  const match = matchFilm('dental', [item('x', 'Dental'), item('y', 'Doreza')]);
  assert.strictEqual(match.status, 'found');
  assert.strictEqual(match.item.id, 'x');
});

check('two products with the same size: the one called a film wins over a cassette, otherwise it is ambiguous', () => {
  const cassette = matchFilm('24 x 30 cm', [item('k', 'Kasetë 24×30'), item('f', 'Filma 24×30')]);
  assert.strictEqual(cassette.status, 'found');
  assert.strictEqual(cassette.item.id, 'f');
  const twins = matchFilm('24 x 30 cm', [item('f1', 'Filma 24×30 Agfa'), item('f2', 'Filma 24×30 Fuji')]);
  assert.strictEqual(twins.status, 'ambiguous');
  assert.deepStrictEqual(twins.items.map((i) => i.id), ['f1', 'f2']);
  const plain = matchFilm('24 x 30 cm', [item('p1', 'Letër 24×30'), item('p2', 'Kasetë 24×30')]);
  assert.strictEqual(plain.status, 'ambiguous');
});

check('two products with the same size: the one written exactly like the film wins', () => {
  const match = matchFilm('24 × 30 cm', [item('x', '24 × 30 cm'), item('y', 'Filma 24×30 Fuji'), item('z', 'Filma 24×30 Agfa')]);
  assert.strictEqual(match.status, 'found');
  assert.strictEqual(match.item.id, 'x');
});

check('"×", "x" and "*" are the same letter when a product is written exactly like the film', () => {
  for (const name of ['24 x 30 cm', '24x30 CM', '24 * 30 cm', '24 × 30 cm']) {
    const match = matchFilm('24 × 30 cm', [item('x', name), item('y', 'Filma 24×30 Fuji'), item('z', 'Filma 24×30 Agfa')]);
    assert.strictEqual(match.status, 'found', name);
    assert.strictEqual(match.item.id, 'x', name);
  }
  // Without an exact match the two film products stay ambiguous.
  assert.strictEqual(matchFilm('24 × 30 cm', [item('y', 'Filma 24×30 Fuji'), item('z', 'Filma 24×30 Agfa')]).status, 'ambiguous');
});

check('a product counted in boxes is not taken from one sheet at a time', () => {
  const match = matchFilm('13 x 18', [item('a', 'Filma 13×18', 5, 'kuti')]);
  assert.strictEqual(match.status, 'packed');
  assert.strictEqual(match.item.id, 'a');
  assert.strictEqual(matchFilm('13 x 18', [item('a', 'Filma 13×18', 500, 'copë')]).status, 'found');
  assert.strictEqual(matchFilm('13 x 18', [item('a', 'Filma 13×18', 500, '')]).status, 'found', 'no unit at all is fine');
});

// ───────────────────────────────────────── one record

const levels = (entries) => new Map(Object.entries(entries));

check('a new record takes its sheet and the ledger remembers it', () => {
  const plan = planMove(null, { itemId: 'a', count: 1 }, levels({ a: 50 }));
  assert.strictEqual(plan.after.get('a'), 49);
  assert.deepStrictEqual([...plan.changed], [['a', 49]]);
  assert.deepStrictEqual(plan.move, { itemId: 'a', quantity: 1 });
  assert.deepStrictEqual(plan.taken, { itemId: 'a', count: 1, wanted: 1 });
  assert.strictEqual(plan.returned, null);
  assert.strictEqual(plan.unchanged, false);
});

check('two sheets for "2× [13×18]"', () => {
  const plan = planMove(null, { itemId: 'a', count: 2 }, levels({ a: 50 }));
  assert.strictEqual(plan.after.get('a'), 48);
  assert.deepStrictEqual(plan.move, { itemId: 'a', quantity: 2 });
});

check('the stock never goes below 0: what is there is taken, and the ledger says how much that was', () => {
  const short = planMove(null, { itemId: 'a', count: 2 }, levels({ a: 1 }));
  assert.strictEqual(short.after.get('a'), 0);
  assert.deepStrictEqual(short.taken, { itemId: 'a', count: 1, wanted: 2 });
  assert.deepStrictEqual(short.move, { itemId: 'a', quantity: 1 });

  const none = planMove(null, { itemId: 'a', count: 1 }, levels({ a: 0 }));
  assert.deepStrictEqual(none.taken, { itemId: 'a', count: 0, wanted: 1 });
  assert.deepStrictEqual(none.move, { itemId: 'a', quantity: 0 }, 'settled, so it is not offered as an old record later');
  assert.strictEqual(none.changed.size, 0);
  assert.strictEqual(none.unchanged, false, 'but the ledger still has to be written');
});

check('changing the film puts the old sheets back and takes the new ones', () => {
  const plan = planMove({ itemId: 'a', quantity: 1 }, { itemId: 'b', count: 1 }, levels({ a: 49, b: 30 }));
  assert.deepStrictEqual([...plan.changed].sort(), [['a', 50], ['b', 29]]);
  assert.deepStrictEqual(plan.returned, { itemId: 'a', count: 1 });
  assert.deepStrictEqual(plan.taken, { itemId: 'b', count: 1, wanted: 1 });
  assert.deepStrictEqual(plan.move, { itemId: 'b', quantity: 1 });
});

check('the same product with another number of sheets only moves the difference', () => {
  const more = planMove({ itemId: 'a', quantity: 1 }, { itemId: 'a', count: 2 }, levels({ a: 10 }));
  assert.strictEqual(more.after.get('a'), 9);
  assert.deepStrictEqual(more.move, { itemId: 'a', quantity: 2 });
  const fewer = planMove({ itemId: 'a', quantity: 2 }, { itemId: 'a', count: 1 }, levels({ a: 10 }));
  assert.strictEqual(fewer.after.get('a'), 11);
});

check('saving the same thing again changes nothing (a retry is safe)', () => {
  const plan = planMove({ itemId: 'a', quantity: 1 }, { itemId: 'a', count: 1 }, levels({ a: 49 }));
  assert.strictEqual(plan.changed.size, 0);
  assert.strictEqual(plan.unchanged, true);
  assert.strictEqual(planMove(null, null, levels({ a: 49 })).unchanged, true);
});

check('deleting the record puts its sheets back and drops the ledger entry', () => {
  const plan = planMove({ itemId: 'a', quantity: 2 }, null, levels({ a: 40 }));
  assert.deepStrictEqual([...plan.changed], [['a', 42]]);
  assert.strictEqual(plan.move, null);
  assert.deepStrictEqual(plan.returned, { itemId: 'a', count: 2 });
  assert.strictEqual(plan.unchanged, false);
});

check('what was taken as 0 puts back 0, and a settled entry puts nothing back', () => {
  const zero = planMove({ itemId: 'a', quantity: 0 }, null, levels({ a: 0 }));
  assert.strictEqual(zero.changed.size, 0);
  assert.strictEqual(zero.move, null);
  const declined = planMove({ itemId: '', quantity: 0 }, { itemId: 'a', count: 1 }, levels({ a: 10 }));
  assert.strictEqual(declined.returned, null);
  assert.strictEqual(declined.after.get('a'), 9);
  const declinedDelete = planMove({ itemId: '', quantity: 0 }, null, levels({ a: 10 }));
  assert.strictEqual(declinedDelete.move, null);
  assert.strictEqual(declinedDelete.unchanged, false, 'its entry is still removed');
});

check('a product that was deleted from the stock cannot take or give anything back', () => {
  const gone = planMove({ itemId: 'gone', quantity: 1 }, { itemId: 'a', count: 1 }, levels({ a: 10 }));
  assert.strictEqual(gone.returned, null);
  assert.strictEqual(gone.after.get('a'), 9);
  const missing = planMove(null, { itemId: 'gone', count: 1 }, levels({ a: 10 }));
  assert.strictEqual(missing.missing, true);
  assert.strictEqual(missing.move, null);
  assert.strictEqual(missing.changed.size, 0);
});

check('putting sheets back never goes past the biggest quantity a product can hold', () => {
  const plan = planMove({ itemId: 'a', quantity: 5 }, null, levels({ a: MAX_QUANTITY - 2 }));
  assert.strictEqual(plan.after.get('a'), MAX_QUANTITY);
});

// ───────────────────────────────────────── old records

check('old records: only those entered after the product, once each, oldest first', () => {
  const stock = [item('a', 'Filma 13×18', 5, 'copë', 100)];
  const records = [
    record('r5', '13x18', 180),
    record('r3', '2× [13×18]', 160),
    record('r1', '13 x 18 cm', 50), // before the product existed
    record('r4', '18 x 24 cm', 170), // no such product
    record('r2', '13 x 18 cm', 150),
  ];
  const plan = planCatchUp(records, new Set(['r5']), stock);
  assert.strictEqual(plan.lines.length, 1);
  const [line] = plan.lines;
  assert.deepStrictEqual(line.entries, [
    { recordId: 'r2', count: 1, taken: 1 },
    { recordId: 'r3', count: 2, taken: 2 },
  ]);
  assert.deepStrictEqual([line.films, line.taken, line.short, line.after], [3, 3, 0, 2]);
  assert.deepStrictEqual([plan.records, plan.films, plan.taken, plan.short], [2, 3, 3, 0]);
});

check('old records: a product that runs out leaves the newest records short', () => {
  const stock = [item('a', 'Filma 13×18', 2, 'copë', 100)];
  const records = [record('r1', '13x18', 110), record('r2', '13x18', 120), record('r3', '13x18', 130)];
  const [line] = planCatchUp(records, new Set(), stock).lines;
  assert.deepStrictEqual(line.entries.map((e) => [e.recordId, e.taken]), [['r1', 1], ['r2', 1], ['r3', 0]]);
  assert.deepStrictEqual([line.films, line.taken, line.short, line.after], [3, 2, 1, 0]);
});

check('old records: ambiguous, boxed and unknown films are left alone, and each product has its own line', () => {
  const stock = [
    item('a', 'Filma 13×18', 10, 'copë', 100),
    item('b', 'Filma 24×30', 10, 'kuti', 100),
    item('c1', 'Filma 30×40 Agfa', 10, 'copë', 100),
    item('c2', 'Filma 30×40 Fuji', 10, 'copë', 100),
    item('d', 'Filma 18×24', 10, 'copë', 100),
  ];
  const records = [record('r1', '13x18', 200), record('r2', '24x30', 200), record('r3', '30x40', 200), record('r4', '18x24', 200), record('r5', 'Dental', 200)];
  const plan = planCatchUp(records, new Set(), stock);
  assert.deepStrictEqual(plan.lines.map((l) => l.item.id), ['a', 'd']);
});

check('old records: with nothing to take the plan is empty', () => {
  const plan = planCatchUp([record('r1', '13x18', 200)], new Set(['r1']), [item('a', 'Filma 13×18', 10, 'copë', 100)]);
  assert.deepStrictEqual([plan.lines.length, plan.records, plan.films], [0, 0, 0]);
  assert.strictEqual(planCatchUp([], new Set(), []).records, 0);
});

check('handing out sheets oldest first', () => {
  assert.deepStrictEqual(allocate([{ recordId: 'a', count: 2 }, { recordId: 'b', count: 2 }], 3), [
    { recordId: 'a', taken: 2 },
    { recordId: 'b', taken: 1 },
  ]);
  assert.deepStrictEqual(allocate([{ recordId: 'a', count: 1 }], 0), [{ recordId: 'a', taken: 0 }]);
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
