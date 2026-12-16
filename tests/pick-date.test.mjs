// Tests for the date and time picker helpers (src/utils/pickDate.ts). Not part of the app or its build. Run from the project folder:
//   node --import ./tests/register-ts.mjs tests/pick-date.test.mjs
import assert from 'node:assert';

const { clampPart, composeMoment, earliestPickable, monthGrid, shiftMonth, twoDigits, YEARS_BACK } = await import('@/utils/pickDate');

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

const flat = (rows) => rows.flat().filter((d) => d !== null);

// Known calendar facts: 1 December 2026 is a Tuesday, 1 November 2026 a Sunday, 1 February 2027 a Monday, 1 February 2024 a Thursday.
check('December 2026 starts on a Tuesday (one blank cell first, Monday first)', () => {
  const rows = monthGrid(2026, 11);
  assert.deepStrictEqual(rows[0].slice(0, 3), [null, 1, 2]);
  assert.strictEqual(flat(rows).length, 31);
});

check('November 2026 starts on a Sunday (six blank cells first)', () => {
  const rows = monthGrid(2026, 10);
  assert.deepStrictEqual(rows[0], [null, null, null, null, null, null, 1]);
  assert.strictEqual(flat(rows).length, 30);
  assert.strictEqual(rows.length, 6);
});

check('February 2027 fits exactly four full rows', () => {
  const rows = monthGrid(2027, 1);
  assert.strictEqual(rows.length, 4);
  assert.deepStrictEqual(rows[0], [1, 2, 3, 4, 5, 6, 7]);
  assert.deepStrictEqual(rows[3], [22, 23, 24, 25, 26, 27, 28]);
});

check('February 2024 is a leap month with 29 days, starting on a Thursday', () => {
  const rows = monthGrid(2024, 1);
  assert.strictEqual(flat(rows).length, 29);
  assert.deepStrictEqual(rows[0].slice(0, 4), [null, null, null, 1]);
});

check('every row has seven cells and the days run 1..n in order', () => {
  for (let year = 2020; year <= 2030; year++) {
    for (let month = 0; month < 12; month++) {
      const rows = monthGrid(year, month);
      assert.ok(rows.every((r) => r.length === 7), `${year}-${month} row width`);
      const days = flat(rows);
      assert.deepStrictEqual(days, Array.from({ length: days.length }, (_, i) => i + 1), `${year}-${month} order`);
      assert.strictEqual(days.length, new Date(year, month + 1, 0).getDate(), `${year}-${month} length`);
      // The 1st sits in the column of its weekday (Monday = 0).
      assert.strictEqual(rows[0].indexOf(1), (new Date(year, month, 1).getDay() + 6) % 7, `${year}-${month} first column`);
    }
  }
});

check('shiftMonth crosses the year both ways', () => {
  assert.deepStrictEqual(shiftMonth(2026, 11, 1), { year: 2027, month: 0 });
  assert.deepStrictEqual(shiftMonth(2026, 0, -1), { year: 2025, month: 11 });
  assert.deepStrictEqual(shiftMonth(2026, 5, 0), { year: 2026, month: 5 });
  assert.deepStrictEqual(shiftMonth(2026, 2, -14), { year: 2025, month: 0 });
  assert.deepStrictEqual(shiftMonth(2026, 2, 25), { year: 2028, month: 3 });
});

check('earliestPickable is 1 January, five years before the current year', () => {
  assert.strictEqual(YEARS_BACK, 5);
  assert.strictEqual(earliestPickable(new Date(2026, 11, 16, 9, 30).getTime()), new Date(2021, 0, 1).getTime());
  assert.strictEqual(earliestPickable(new Date(2027, 0, 1, 0, 0).getTime()), new Date(2022, 0, 1).getTime());
});

check('composeMoment gives local time with no seconds', () => {
  const ms = composeMoment(2026, 11, 10, 14, 5);
  const d = new Date(ms);
  assert.deepStrictEqual([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds()], [2026, 11, 10, 14, 5, 0, 0]);
});

check('clampPart keeps what is typed between 0 and the maximum', () => {
  assert.strictEqual(clampPart('', 23), 0);
  assert.strictEqual(clampPart('7', 23), 7);
  assert.strictEqual(clampPart('07', 23), 7);
  assert.strictEqual(clampPart('99', 23), 23);
  assert.strictEqual(clampPart('75', 59), 59);
  assert.strictEqual(clampPart('a1b2', 59), 12);
  assert.strictEqual(clampPart('-5', 59), 5);
});

check('twoDigits pads', () => {
  assert.strictEqual(twoDigits(0), '00');
  assert.strictEqual(twoDigits(7), '07');
  assert.strictEqual(twoDigits(23), '23');
});

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
