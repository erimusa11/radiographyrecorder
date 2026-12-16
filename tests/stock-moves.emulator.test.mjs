// Runs the app's own stock code (src/lib/stockMoves.ts, and listRecordsEnteredSince in src/lib/records.ts) against the local Firestore
// emulator and the real firestore.rules, with the phone's storage module swapped for tests/emulator-storage.mjs. It proves that the
// transactions really do what the planner says: the stock follows the records, two phones at once lose nothing, nothing is taken
// twice, and the biggest catch-up chunk is accepted by the rules. Not part of the app or its build.
//
// Needs Java (Android Studio's bundled one works) and the same temporary folder as firestore-rules.test.mjs (it has
// @firebase/rules-unit-testing). Copy this file and firestore.rules there, then, with the project folder in PROJECT:
//   npx firebase emulators:exec --only firestore --project rr-rules-test \
//     "node --import file:///$PROJECT/tests/register-emulator.mjs stock-moves.emulator.test.mjs firestore.rules"
import assert from 'node:assert';
import fs from 'node:fs';

import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, setDoc, setLogLevel, writeBatch } from 'firebase/firestore';

setLogLevel('error');

const storage = await import('@/lib/storage');
const { applyCatchUpChunk, CATCH_UP_CHUNK, declineMoves, listMoveIds, syncMove } = await import('@/lib/stockMoves');
const { adjustStockQuantity, updateStockItem } = await import('@/lib/stock');
const { listRecordsEnteredSince } = await import('@/lib/records');

const PROJECT_ID = 'rr-rules-test';
const env = await initializeTestEnvironment({ projectId: PROJECT_ID, firestore: { rules: fs.readFileSync(process.argv[2], 'utf8') } });
const address = process.env.FIRESTORE_EMULATOR_HOST;
const host = address.slice(0, address.lastIndexOf(':'));
const port = Number(address.slice(address.lastIndexOf(':') + 1));
/** From now on the app's database code works as this user. */
const as = (uid) => storage.connect(uid, PROJECT_ID, host, port);
as('staff1');

const staff = { uid: 'staff1', email: null, isDemo: false };
const outsider = { uid: 'outsider', email: null, isDemo: false };

const day = 86_400_000;
const now = Date.now();
const product = (name, quantity, unit = 'copë') => ({ name, quantity, unit, minQuantity: 0, createdAt: new Date(now - 30 * day), updatedAt: new Date(now - 30 * day), createdBy: 'staff1', updatedBy: 'staff1' });
const patient = (createdAt) => ({
  fullName: 'Ana Hoxha', idNumber: '', residence: 'Shijak', age: 30, referringDoctor: '', examType: 'Gjoksi', filmType: '13 x 18 cm',
  examAt: new Date(createdAt), createdAt: new Date(createdAt), updatedAt: new Date(createdAt), createdBy: 'staff1', updatedBy: 'staff1',
});

await env.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore();
  await setDoc(doc(db, 'staff/staff1'), { active: true });
  await setDoc(doc(db, 'stock/f1'), product('Filma 13×18', 20));
  await setDoc(doc(db, 'stock/f2'), product('Filma 18×24', 2));
  await setDoc(doc(db, 'stock/f3'), product('Filma 24×30', 10));
  await setDoc(doc(db, 'stock/f4'), product('Filma 35×43', 1000));
  await setDoc(doc(db, 'stock/f5'), product('Filma 30×40', 100));
  await setDoc(doc(db, 'stock/f6'), product('Filma 40×50', 10));
  await setDoc(doc(db, 'stock/f7'), product('Filma 50×60', 99_999));
  // An entry made long ago, and records entered on different days.
  await setDoc(doc(db, 'stockMoves/old1'), { itemId: 'f1', quantity: 1, createdAt: new Date(now - 100 * day), updatedAt: new Date(now - 100 * day), createdBy: 'staff1', updatedBy: 'staff1' });
  await setDoc(doc(db, 'radiographs/p-old'), patient(now - 50 * day));
  await setDoc(doc(db, 'radiographs/p-mid'), patient(now - 20 * day));
  await setDoc(doc(db, 'radiographs/p-new'), patient(now - 5 * day));
});

async function peek(path) {
  let data = null;
  await env.withSecurityRulesDisabled(async (ctx) => {
    const snap = await getDoc(doc(ctx.firestore(), path));
    data = snap.exists() ? snap.data() : null;
  });
  return data;
}
async function idsIn(name) {
  let list = [];
  await env.withSecurityRulesDisabled(async (ctx) => {
    list = (await getDocs(collection(ctx.firestore(), name))).docs.map((d) => d.id);
  });
  return list.sort();
}
/** Writes many documents at once, outside the rules ([path, data] pairs). */
async function bulkWrite(entries) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (let start = 0; start < entries.length; start += 450) {
      const batch = writeBatch(db);
      for (const [path, data] of entries.slice(start, start + 450)) batch.set(doc(db, path), data);
      await batch.commit();
    }
  });
}
const quantityOf = async (id) => (await peek(`stock/${id}`)).quantity;
const moveOf = async (id) => {
  const data = await peek(`stockMoves/${id}`);
  return data && { itemId: data.itemId, quantity: data.quantity };
};

let pass = 0;
let fail = 0;
async function check(name, run) {
  try {
    await run();
    pass += 1;
    console.log('PASS', name);
  } catch (error) {
    fail += 1;
    console.log('FAIL', name, '->', String(error.message).split('\n')[0]);
  }
}

// ───────────────────────────────────────── a record takes its film, and changing or deleting it keeps the stock right

await check('a new record takes its sheet out of the product and writes the ledger entry', async () => {
  const result = await syncMove(staff, 'r1', { itemId: 'f1', count: 1 });
  assert.strictEqual(result.status, 'done');
  assert.deepStrictEqual(result.plan.taken, { itemId: 'f1', count: 1, wanted: 1 });
  assert.strictEqual(await quantityOf('f1'), 19);
  assert.deepStrictEqual(await moveOf('r1'), { itemId: 'f1', quantity: 1 });
  const entry = await peek('stockMoves/r1');
  assert.strictEqual(entry.createdBy, 'staff1');
  assert.strictEqual(entry.updatedBy, 'staff1');
  assert.ok(entry.createdAt && entry.updatedAt);
  assert.strictEqual((await peek('stock/f1')).updatedBy, 'staff1');
});

let createdAt;
await check('saving the same thing again changes nothing (a retry after a slow connection)', async () => {
  const before = await peek('stockMoves/r1');
  createdAt = before.createdAt.toMillis();
  const result = await syncMove(staff, 'r1', { itemId: 'f1', count: 1 });
  assert.strictEqual(result.status, 'skipped');
  assert.strictEqual(await quantityOf('f1'), 19);
  assert.strictEqual((await peek('stockMoves/r1')).updatedAt.toMillis(), before.updatedAt.toMillis());
});

await check('another film puts the first one back and takes the new one; the entry keeps its creation time', async () => {
  const result = await syncMove(staff, 'r1', { itemId: 'f2', count: 1 });
  assert.strictEqual(result.status, 'done');
  assert.deepStrictEqual(result.plan.returned, { itemId: 'f1', count: 1 });
  assert.strictEqual(await quantityOf('f1'), 20);
  assert.strictEqual(await quantityOf('f2'), 1);
  assert.deepStrictEqual(await moveOf('r1'), { itemId: 'f2', quantity: 1 });
  assert.strictEqual((await peek('stockMoves/r1')).createdAt.toMillis(), createdAt);
});

await check('the same product with another number of sheets only moves the difference', async () => {
  await syncMove(staff, 'r2', { itemId: 'f1', count: 2 });
  assert.strictEqual(await quantityOf('f1'), 18);
  await syncMove(staff, 'r2', { itemId: 'f1', count: 1 });
  assert.strictEqual(await quantityOf('f1'), 19);
  assert.deepStrictEqual(await moveOf('r2'), { itemId: 'f1', quantity: 1 });
});

await check('deleting the record gives the sheets back and removes the entry', async () => {
  const result = await syncMove(staff, 'r2', null);
  assert.strictEqual(result.status, 'done');
  assert.strictEqual(await quantityOf('f1'), 20);
  assert.strictEqual(await moveOf('r2'), null);
  assert.strictEqual((await syncMove(staff, 'r2', null)).status, 'skipped', 'a second delete has nothing to do');
});

await check('the stock never goes below 0, and the ledger says what was really taken', async () => {
  // f2 has 1 sheet left (r1 holds the other one).
  const big = await syncMove(staff, 'r3', { itemId: 'f2', count: 3 });
  assert.deepStrictEqual(big.plan.taken, { itemId: 'f2', count: 1, wanted: 3 });
  assert.strictEqual(await quantityOf('f2'), 0);
  assert.deepStrictEqual(await moveOf('r3'), { itemId: 'f2', quantity: 1 });
  const none = await syncMove(staff, 'r4', { itemId: 'f2', count: 1 });
  assert.deepStrictEqual(none.plan.taken, { itemId: 'f2', count: 0, wanted: 1 });
  assert.strictEqual(await quantityOf('f2'), 0);
  assert.deepStrictEqual(await moveOf('r4'), { itemId: 'f2', quantity: 0 }, 'an entry with nothing taken is still written, so it is not offered later');
  // Deleting r3 gives its one sheet back; r4 can then take it.
  await syncMove(staff, 'r3', null);
  assert.strictEqual(await quantityOf('f2'), 1);
  await syncMove(staff, 'r4', { itemId: 'f2', count: 1 });
  assert.strictEqual(await quantityOf('f2'), 0);
  assert.deepStrictEqual(await moveOf('r4'), { itemId: 'f2', quantity: 1 });
  // Put everything back to how it was.
  await syncMove(staff, 'r4', null);
  await syncMove(staff, 'r1', null);
  assert.strictEqual(await quantityOf('f2'), 2);
  assert.strictEqual(await quantityOf('f1'), 20);
});

await check('only-if-counted leaves a record alone that never took anything', async () => {
  const result = await syncMove(staff, 'r5', { itemId: 'f1', count: 1 }, true);
  assert.strictEqual(result.status, 'skipped');
  assert.strictEqual(await moveOf('r5'), null);
  assert.strictEqual(await quantityOf('f1'), 20);
});

await check('only-if-counted does change a record that did take films', async () => {
  await syncMove(staff, 'r6', { itemId: 'f1', count: 1 });
  const result = await syncMove(staff, 'r6', { itemId: 'f3', count: 1 }, true);
  assert.strictEqual(result.status, 'done');
  assert.strictEqual(await quantityOf('f1'), 20);
  assert.strictEqual(await quantityOf('f3'), 9);
  await syncMove(staff, 'r6', null);
  assert.strictEqual(await quantityOf('f3'), 10);
});

await check('a product that was deleted meanwhile is reported and nothing is written', async () => {
  const result = await syncMove(staff, 'r7', { itemId: 'gone', count: 1 });
  assert.strictEqual(result.status, 'done');
  assert.strictEqual(result.plan.missing, true);
  assert.strictEqual(await moveOf('r7'), null);
});

await check('three phones saving at the same moment lose no change', async () => {
  const before = await quantityOf('f1');
  const results = await Promise.all([
    syncMove(staff, 'c-a', { itemId: 'f1', count: 1 }),
    syncMove(staff, 'c-b', { itemId: 'f1', count: 2 }),
    syncMove(staff, 'c-c', { itemId: 'f1', count: 1 }),
  ]);
  assert.ok(results.every((r) => r.status === 'done'));
  assert.strictEqual(await quantityOf('f1'), before - 4);
  assert.deepStrictEqual([await moveOf('c-a'), await moveOf('c-b'), await moveOf('c-c')].map((m) => m.quantity), [1, 2, 1]);
  for (const id of ['c-a', 'c-b', 'c-c']) await syncMove(staff, id, null);
  assert.strictEqual(await quantityOf('f1'), before);
});

await check('someone who is not on the staff list is refused, with the code the app tells them about', async () => {
  as('outsider');
  try {
    await assert.rejects(() => syncMove(outsider, 'zz1', { itemId: 'f1', count: 1 }), (error) => error.code === 'permission-denied');
  } finally {
    as('staff1');
  }
  assert.strictEqual(await quantityOf('f1'), 20);
  assert.strictEqual(await moveOf('zz1'), null);
});

// ───────────────────────────────────────── the "+" and "−" buttons and the product form

await check('"+" and "−" move the number the database holds now, not the one an old screen shows', async () => {
  // The screen of this phone still shows 10 for f6, but a record saved on another phone has taken 3 sheets since.
  await syncMove(staff, 'q1', { itemId: 'f6', count: 3 });
  assert.strictEqual(await quantityOf('f6'), 7);
  assert.strictEqual(await adjustStockQuantity(staff, 'f6', 1), 8, 'not 11: the 3 sheets taken meanwhile stay taken');
  assert.strictEqual(await quantityOf('f6'), 8);
  assert.strictEqual(await adjustStockQuantity(staff, 'f6', -2), 6);
  assert.strictEqual(await quantityOf('f6'), 6);
  await syncMove(staff, 'q1', null);
  assert.strictEqual(await quantityOf('f6'), 9);
});

await check('"−" stops at 0 and "+" at the top, and a step that changes nothing writes nothing', async () => {
  assert.strictEqual(await adjustStockQuantity(staff, 'f6', -100), 0);
  assert.strictEqual(await quantityOf('f6'), 0);
  const written = (await peek('stock/f6')).updatedAt.toMillis();
  assert.strictEqual(await adjustStockQuantity(staff, 'f6', -1), 0);
  assert.strictEqual((await peek('stock/f6')).updatedAt.toMillis(), written, 'nothing was written');
  assert.strictEqual(await adjustStockQuantity(staff, 'f6', 9), 9);
  assert.strictEqual(await adjustStockQuantity(staff, 'f7', 50), 100_000);
  assert.strictEqual(await quantityOf('f7'), 100_000);
  assert.strictEqual(await adjustStockQuantity(staff, 'f7', -1), 99_999);
});

await check('several taps at once add up exactly', async () => {
  const before = await quantityOf('f6');
  const results = await Promise.all([1, 1, 1, -1, 1].map((step) => adjustStockQuantity(staff, 'f6', step)));
  assert.strictEqual(results.length, 5);
  assert.strictEqual(await quantityOf('f6'), before + 3);
  await adjustStockQuantity(staff, 'f6', -3);
  assert.strictEqual(await quantityOf('f6'), before);
});

await check('the product form keeps the number of the database unless a new count was typed', async () => {
  // The form was opened when f6 held 9; a record saved on another phone has taken 3 sheets since.
  await syncMove(staff, 'q2', { itemId: 'f6', count: 3 });
  assert.strictEqual(await quantityOf('f6'), 6);
  const fields = { name: 'Filma 40×50 Fuji', quantity: 9, unit: 'copë', minQuantity: 2 };
  assert.strictEqual(await updateStockItem(staff, 'f6', fields, false), 6, 'the old 9 on the screen is not written back');
  const data = await peek('stock/f6');
  assert.strictEqual(data.quantity, 6);
  assert.strictEqual(data.name, 'Filma 40×50 Fuji');
  assert.strictEqual(data.minQuantity, 2);
  assert.strictEqual(data.updatedBy, 'staff1');
  // A count that was typed is written as it is.
  assert.strictEqual(await updateStockItem(staff, 'f6', { ...fields, quantity: 40 }, true), 40);
  assert.strictEqual(await quantityOf('f6'), 40);
  // Deleting the record gives its 3 sheets back, on top of the new count.
  await syncMove(staff, 'q2', null);
  assert.strictEqual(await quantityOf('f6'), 43);
  await updateStockItem(staff, 'f6', { ...fields, quantity: 9 }, true);
});

await check('a product that was deleted meanwhile is reported as not found', async () => {
  await assert.rejects(() => adjustStockQuantity(staff, 'nope', 1), (error) => error.code === 'not-found');
  await assert.rejects(() => updateStockItem(staff, 'nope', { name: 'X', quantity: 1, unit: '', minQuantity: 0 }, true), (error) => error.code === 'not-found');
  await assert.rejects(() => updateStockItem(staff, 'nope', { name: 'X', quantity: 1, unit: '', minQuantity: 0 }, false), (error) => error.code === 'not-found');
});

await check('someone who is not on the staff list cannot move the numbers either', async () => {
  as('outsider');
  try {
    await assert.rejects(() => adjustStockQuantity(outsider, 'f6', 1), (error) => error.code === 'permission-denied');
    await assert.rejects(
      () => updateStockItem(outsider, 'f6', { name: 'Hacked', quantity: 1, unit: '', minQuantity: 0 }, true),
      (error) => error.code === 'permission-denied',
    );
  } finally {
    as('staff1');
  }
  assert.strictEqual(await quantityOf('f6'), 9);
  assert.strictEqual((await peek('stock/f6')).name, 'Filma 40×50 Fuji');
});

// ───────────────────────────────────────── the catch-up of old records

await check('old records are taken out of one product in one go, and each gets its entry', async () => {
  const result = await applyCatchUpChunk(staff, 'f3', [
    { recordId: 'k1', count: 1 },
    { recordId: 'k2', count: 2 },
    { recordId: 'k3', count: 1 },
  ]);
  assert.deepStrictEqual(result, { taken: 4, wanted: 4, left: 6, missing: false });
  assert.strictEqual(await quantityOf('f3'), 6);
  assert.deepStrictEqual([await moveOf('k1'), await moveOf('k2'), await moveOf('k3')].map((m) => m.quantity), [1, 2, 1]);
});

await check('doing it again, or with one record that already has an entry, is refused as a whole: nothing is taken twice', async () => {
  await assert.rejects(() => applyCatchUpChunk(staff, 'f3', [{ recordId: 'k1', count: 1 }, { recordId: 'k2', count: 2 }, { recordId: 'k3', count: 1 }]), (error) => error.code === 'permission-denied');
  await assert.rejects(() => applyCatchUpChunk(staff, 'f3', [{ recordId: 'k3', count: 1 }, { recordId: 'k4', count: 1 }]), (error) => error.code === 'permission-denied');
  assert.strictEqual(await quantityOf('f3'), 6);
  assert.strictEqual(await moveOf('k4'), null);
});

await check('when the product runs out, the oldest records take what is there and the rest get an entry of 0', async () => {
  const result = await applyCatchUpChunk(staff, 'f3', [
    { recordId: 'k5', count: 4 },
    { recordId: 'k6', count: 4 },
    { recordId: 'k7', count: 1 },
  ]);
  assert.deepStrictEqual(result, { taken: 6, wanted: 9, left: 0, missing: false });
  assert.strictEqual(await quantityOf('f3'), 0);
  assert.deepStrictEqual([await moveOf('k5'), await moveOf('k6'), await moveOf('k7')].map((m) => m.quantity), [4, 2, 0]);
});

await check('a product that was deleted meanwhile takes nothing and writes nothing', async () => {
  const result = await applyCatchUpChunk(staff, 'nope', [{ recordId: 'k8', count: 1 }]);
  assert.strictEqual(result.missing, true);
  assert.strictEqual(result.taken, 0);
  assert.strictEqual(await moveOf('k8'), null);
});

await check(`the biggest chunk (${CATCH_UP_CHUNK} records) goes through in one transaction`, async () => {
  const entries = Array.from({ length: CATCH_UP_CHUNK }, (_, index) => ({ recordId: `big-${index}`, count: 1 }));
  const result = await applyCatchUpChunk(staff, 'f4', entries);
  assert.deepStrictEqual(result, { taken: CATCH_UP_CHUNK, wanted: CATCH_UP_CHUNK, left: 1000 - CATCH_UP_CHUNK, missing: false });
  assert.strictEqual(await quantityOf('f4'), 1000 - CATCH_UP_CHUNK);
  assert.strictEqual((await idsIn('stockMoves')).filter((id) => id.startsWith('big-')).length, CATCH_UP_CHUNK);
});

await check('a chunk with one record that already has an entry is refused whole, even a big one', async () => {
  const entries = Array.from({ length: CATCH_UP_CHUNK }, (_, index) => ({ recordId: index === 7 ? 'big-3' : `fresh-${index}`, count: 1 }));
  await assert.rejects(() => applyCatchUpChunk(staff, 'f4', entries), (error) => error.code === 'permission-denied');
  assert.strictEqual(await quantityOf('f4'), 1000 - CATCH_UP_CHUNK);
  assert.ok(!(await idsIn('stockMoves')).some((id) => id.startsWith('fresh-')));
});

await check('"Mos i zbrit" settles records without taking anything, in batches', async () => {
  const ids = Array.from({ length: CATCH_UP_CHUNK + 50 }, (_, index) => `skip-${index}`);
  const before = await quantityOf('f5');
  await declineMoves(staff, ids);
  assert.strictEqual(await quantityOf('f5'), before);
  assert.strictEqual((await idsIn('stockMoves')).filter((id) => id.startsWith('skip-')).length, ids.length);
  assert.deepStrictEqual(await moveOf('skip-0'), { itemId: '', quantity: 0 });
  assert.deepStrictEqual(await moveOf(`skip-${ids.length - 1}`), { itemId: '', quantity: 0 });
});

await check('declining nothing does nothing', async () => {
  await declineMoves(staff, []);
});

await check('a settled record is left alone when it is edited, but takes its film if it is saved as a fresh one', async () => {
  const before = await quantityOf('f5');
  const edited = await syncMove(staff, 'skip-1', { itemId: 'f5', count: 1 }, true);
  assert.strictEqual(edited.status, 'skipped');
  assert.strictEqual(await quantityOf('f5'), before);
  const created = (await peek('stockMoves/skip-1')).createdAt.toMillis();
  const taken = await syncMove(staff, 'skip-1', { itemId: 'f5', count: 1 });
  assert.strictEqual(taken.status, 'done');
  assert.strictEqual(await quantityOf('f5'), before - 1);
  assert.deepStrictEqual(await moveOf('skip-1'), { itemId: 'f5', quantity: 1 });
  assert.strictEqual((await peek('stockMoves/skip-1')).createdAt.toMillis(), created);
  await syncMove(staff, 'skip-1', null);
  assert.strictEqual(await quantityOf('f5'), before);
});

// ───────────────────────────────────────── reading what the catch-up needs

await check('the ledger is listed from a given day on', async () => {
  const all = await listMoveIds(staff, 0);
  assert.ok(all.has('old1') && all.has('k1') && all.has('big-0'));
  const recent = await listMoveIds(staff, now - 10 * day);
  assert.ok(!recent.has('old1'), 'the entry from 100 days ago is left out');
  assert.ok(recent.has('k1') && recent.has('skip-0'));
  assert.strictEqual((await listMoveIds(staff, now + day)).size, 0);
});

await check('records entered since a day come oldest first', async () => {
  assert.deepStrictEqual((await listRecordsEnteredSince(staff, now - 60 * day)).map((r) => r.id), ['p-old', 'p-mid', 'p-new']);
  assert.deepStrictEqual((await listRecordsEnteredSince(staff, now - 30 * day)).map((r) => r.id), ['p-mid', 'p-new']);
  assert.deepStrictEqual((await listRecordsEnteredSince(staff, now - 1 * day)).map((r) => r.id), []);
  const [first] = await listRecordsEnteredSince(staff, now - 25 * day);
  assert.strictEqual(first.filmType, '13 x 18 cm');
  assert.ok(Math.abs(first.createdAt - (now - 20 * day)) < 2000);
});

// The most that is read is cut from the OLD end: a recent record whose stock update failed must never fall outside the list.
// (These two write thousands of documents, so they run last.)

await check('when there are more records than the limit, the newest are the ones read (still oldest first)', async () => {
  const total = 2005;
  await bulkWrite(Array.from({ length: total }, (_, index) => [`radiographs/cap-${String(index).padStart(4, '0')}`, patient(now - (total - index) * 1000)]));
  const list = await listRecordsEnteredSince(staff, now - day);
  assert.strictEqual(list.length, 2000);
  assert.strictEqual(list[0].id, 'cap-0005', 'the 5 oldest are the ones left out');
  assert.strictEqual(list[list.length - 1].id, 'cap-2004');
  assert.ok(list.every((record, index) => index === 0 || list[index - 1].createdAt <= record.createdAt), 'oldest first');
});

await check('when there are more ledger entries than the limit, the newest are the ones read', async () => {
  const total = 5005;
  const stamp = (index) => new Date(now - 2 * day + index * 1000);
  const entry = (index) => ({ itemId: '', quantity: 0, createdAt: stamp(index), updatedAt: stamp(index), createdBy: 'staff1', updatedBy: 'staff1' });
  await bulkWrite(Array.from({ length: total }, (_, index) => [`stockMoves/ledger-${String(index).padStart(4, '0')}`, entry(index)]));
  const ids = await listMoveIds(staff, now - 3 * day);
  assert.strictEqual(ids.size, 5000);
  assert.ok(ids.has('ledger-5004'), 'the newest is there');
  assert.ok(!ids.has('ledger-0000'), 'the oldest is the one left out');
});

console.log(`\n${pass} passed, ${fail} failed`);
await env.cleanup();
process.exit(fail ? 1 : 0);
