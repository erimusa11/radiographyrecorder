// Tests for firestore.rules, run against the local Firestore emulator (111 checks). Not part of the app or its build.
//
// Needs Java (Android Studio's bundled one works). To run, in an empty temporary folder:
//   npm init -y && npm i @firebase/rules-unit-testing@5 firebase@12 firebase-tools@14
//   copy this file and firestore.rules into that folder, then:
//   npx firebase emulators:exec --only firestore --project rr-rules-test "node firestore-rules.test.mjs firestore.rules"
// Re-run it every time firestore.rules changes, before publishing the rules.
import assert from 'node:assert';
import fs from 'node:fs';

import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, limit, query, runTransaction, serverTimestamp, setDoc, setLogLevel, updateDoc, where, writeBatch } from 'firebase/firestore';

setLogLevel('error');

const RULES = process.argv[2];
const env = await initializeTestEnvironment({
  projectId: 'rr-rules-test',
  firestore: { rules: fs.readFileSync(RULES, 'utf8') },
});

const now = new Date();
const later = new Date(now.getTime() + 60_000);

const rec = (uid, over = {}) => ({
  fullName: 'Ana Hoxha', idNumber: 'K123', residence: 'Shijak', age: 30, referringDoctor: 'Dr. Leka',
  examType: 'Gjoksi', filmType: '24 x 30 cm', examAt: now, createdAt: now, updatedAt: now, createdBy: uid, updatedBy: uid, ...over,
});
const stock = (uid, over = {}) => ({
  name: 'Film', quantity: 5, unit: 'kuti', minQuantity: 2, createdAt: now, updatedAt: now, createdBy: uid, updatedBy: uid, ...over,
});
const move = (uid, over = {}) => ({
  itemId: 's1', quantity: 1, createdAt: now, updatedAt: now, createdBy: uid, updatedBy: uid, ...over,
});
const buy = (uid, over = {}) => ({
  name: 'Gjel', quantity: 2, unit: 'copë', done: false, createdAt: now, updatedAt: now, createdBy: uid, updatedBy: uid, ...over,
});

await env.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore();
  await setDoc(doc(db, 'staff/staff1'), { active: true });
  await setDoc(doc(db, 'radiographs/r1'), rec('staff1'));
  // A record saved before the category existed: it has none, and must stay editable.
  await setDoc(doc(db, 'radiographs/r2'), rec('staff1'));
  await setDoc(doc(db, 'stock/s1'), stock('staff1'));
  await setDoc(doc(db, 'stock/t1'), stock('staff1', { quantity: 10, unit: 'copë' }));
  await setDoc(doc(db, 'stock/t2'), stock('staff1', { quantity: 3, unit: 'copë' }));
  await setDoc(doc(db, 'stockMoves/m1'), move('staff1'));
  // A line saved before the amount existed: no quantity, no unit.
  await setDoc(doc(db, 'shopping/b1'), { name: 'Vjetër', done: false, createdAt: now, updatedAt: now, createdBy: 'staff1', updatedBy: 'staff1' });
  await setDoc(doc(db, 'settings/options'), { examTypes: ['Gjoksi'], filmTypes: ['24 x 30 cm'], doctors: [] });
});

const staff = env.authenticatedContext('staff1').firestore();
const outsider = env.authenticatedContext('outsider').firestore();
const anon = env.unauthenticatedContext().firestore();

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
const ok = (name, fn) => check(name, () => assertSucceeds(fn()));
const no = (name, fn) => check(name, () => assertFails(fn()));

// --- who gets in
for (const path of ['radiographs/r1', 'stock/s1', 'stockMoves/m1', 'shopping/b1', 'settings/options']) {
  await no(`anonymous cannot read ${path}`, () => getDoc(doc(anon, path)));
  await no(`signed-in non-staff cannot read ${path}`, () => getDoc(doc(outsider, path)));
  await ok(`staff can read ${path}`, () => getDoc(doc(staff, path)));
}
await no('anonymous cannot list radiographs', () => getDocs(collection(anon, 'radiographs')));
await no('non-staff cannot list radiographs', () => getDocs(collection(outsider, 'radiographs')));
await ok('staff can list radiographs', () => getDocs(collection(staff, 'radiographs')));
await no('non-staff cannot create a record', () => setDoc(doc(outsider, 'radiographs/x1'), rec('outsider')));
await no('non-staff cannot delete a record', () => deleteDoc(doc(outsider, 'radiographs/r1')));
await no('non-staff cannot change the lists', () => setDoc(doc(outsider, 'settings/options'), { examTypes: [], filmTypes: [], doctors: [] }));

// --- the staff list itself
await no('staff cannot read the staff list', () => getDoc(doc(staff, 'staff/staff1')));
await no('non-staff cannot add themselves to staff', () => setDoc(doc(outsider, 'staff/outsider'), { active: true }));
await no('staff cannot add someone to staff', () => setDoc(doc(staff, 'staff/friend'), { active: true }));
await no('staff cannot list the staff collection', () => getDocs(collection(staff, 'staff')));

// --- records
await ok('staff can create a valid record', () => setDoc(doc(staff, 'radiographs/a1b2c3d4'), rec('staff1')));
await no('record with an extra field is refused', () => setDoc(doc(staff, 'radiographs/x2'), rec('staff1', { admin: true })));
await no('record with age 121 is refused', () => setDoc(doc(staff, 'radiographs/x3'), rec('staff1', { age: 121 })));
await no('record with a one-word name of 2 letters is refused', () => setDoc(doc(staff, 'radiographs/x4'), rec('staff1', { fullName: 'Al' })));
await no('record with a name of 121 characters is refused', () => setDoc(doc(staff, 'radiographs/x5'), rec('staff1', { fullName: 'a'.repeat(121) })));
await no('record claiming another creator is refused', () => setDoc(doc(staff, 'radiographs/x6'), rec('someone-else')));
await no('record with a text age is refused', () => setDoc(doc(staff, 'radiographs/x7'), rec('staff1', { age: '30' })));
await no('record with an empty exam type is refused', () => setDoc(doc(staff, 'radiographs/x8'), rec('staff1', { examType: '' })));
await no('record id with a dot is refused', () => setDoc(doc(staff, 'radiographs/bad.id'), rec('staff1')));
await no('record id of 65 characters is refused', () => setDoc(doc(staff, `radiographs/${'a'.repeat(65)}`), rec('staff1')));
await ok('staff can change the name of a record', () => updateDoc(doc(staff, 'radiographs/r1'), { fullName: 'Ana Leka', updatedAt: later, updatedBy: 'staff1' }));
await no('exam date cannot be changed', () => updateDoc(doc(staff, 'radiographs/r1'), { examAt: later, updatedAt: later, updatedBy: 'staff1' }));
await no('creation time cannot be changed', () => updateDoc(doc(staff, 'radiographs/r1'), { createdAt: later, updatedAt: later, updatedBy: 'staff1' }));
await no('creator cannot be changed', () => updateDoc(doc(staff, 'radiographs/r1'), { createdBy: 'staff2', updatedAt: later, updatedBy: 'staff1' }));
await no('an update cannot claim another editor', () => updateDoc(doc(staff, 'radiographs/r1'), { updatedAt: later, updatedBy: 'staff2' }));
await ok('staff can delete a record', () => deleteDoc(doc(staff, 'radiographs/a1b2c3d4')));

// --- the category of a record (with a referral, without one, or with an invoice)
for (const visitType of ['referral', 'noReferral', 'invoice']) {
  await ok(`staff can create a record with the category "${visitType}"`, () => setDoc(doc(staff, `radiographs/c-${visitType}`), rec('staff1', { visitType })));
}
await no('a category that is not one of the three is refused', () => setDoc(doc(staff, 'radiographs/v1'), rec('staff1', { visitType: 'free' })));
await no('an empty category is refused', () => setDoc(doc(staff, 'radiographs/v2'), rec('staff1', { visitType: '' })));
await no('a category that is not text is refused', () => setDoc(doc(staff, 'radiographs/v3'), rec('staff1', { visitType: 1 })));
await no('non-staff cannot create a record with a category', () => setDoc(doc(outsider, 'radiographs/v4'), rec('outsider', { visitType: 'invoice' })));
await ok('a record saved before the category existed can be given one', () => updateDoc(doc(staff, 'radiographs/r1'), { visitType: 'invoice', updatedAt: later, updatedBy: 'staff1' }));
await ok('the category can be changed to another of the three', () => updateDoc(doc(staff, 'radiographs/r1'), { visitType: 'noReferral', updatedAt: later, updatedBy: 'staff1' }));
await no('the category cannot be changed to something else', () => updateDoc(doc(staff, 'radiographs/r1'), { visitType: 'other', updatedAt: later, updatedBy: 'staff1' }));
await ok('a record can still be corrected after it has a category', () => updateDoc(doc(staff, 'radiographs/r1'), { fullName: 'Ana Leka', updatedAt: later, updatedBy: 'staff1' }));
await ok('an old record without a category can still be corrected', () => updateDoc(doc(staff, 'radiographs/r2'), { residence: 'Durrës', updatedAt: later, updatedBy: 'staff1' }));

// --- stock
await ok('staff can create a stock item', () => setDoc(doc(staff, 'stock/n1'), stock('staff1')));
await no('negative stock quantity is refused', () => setDoc(doc(staff, 'stock/n2'), stock('staff1', { quantity: -1 })));
await no('stock quantity above 100000 is refused', () => setDoc(doc(staff, 'stock/n3'), stock('staff1', { quantity: 100001 })));
await no('stock quantity with decimals is refused', () => setDoc(doc(staff, 'stock/n4'), stock('staff1', { quantity: 1.5 })));
await ok('staff can change a stock quantity', () => updateDoc(doc(staff, 'stock/s1'), { quantity: 4, updatedAt: later, updatedBy: 'staff1' }));
await no('stock creator cannot be changed', () => updateDoc(doc(staff, 'stock/s1'), { createdBy: 'staff2', updatedAt: later, updatedBy: 'staff1' }));
await no('non-staff cannot change stock', () => updateDoc(doc(outsider, 'stock/s1'), { quantity: 0, updatedAt: later, updatedBy: 'outsider' }));
await ok('staff can delete a stock item', () => deleteDoc(doc(staff, 'stock/n1')));

// --- what the stock gave to each record (the ledger: stockMoves)
await ok('staff can list the entries, as the catch-up does', () => getDocs(query(collection(staff, 'stockMoves'), where('createdAt', '>=', new Date(0)), limit(10))));
await no('non-staff cannot list the entries', () => getDocs(collection(outsider, 'stockMoves')));
await ok('staff can create an entry', () => setDoc(doc(staff, 'stockMoves/rec1'), move('staff1')));
await ok('an entry settled without taking anything (no product, quantity 0) is allowed', () => setDoc(doc(staff, 'stockMoves/rec2'), move('staff1', { itemId: '', quantity: 0 })));
await no('an entry with an extra field is refused', () => setDoc(doc(staff, 'stockMoves/x1'), move('staff1', { note: 'x' })));
await no('an entry without its editor is refused', () => {
  const { updatedBy, ...rest } = move('staff1');
  return setDoc(doc(staff, 'stockMoves/x2'), rest);
});
await no('an entry with a negative quantity is refused', () => setDoc(doc(staff, 'stockMoves/x3'), move('staff1', { quantity: -1 })));
await no('an entry with a quantity with decimals is refused', () => setDoc(doc(staff, 'stockMoves/x4'), move('staff1', { quantity: 1.5 })));
await no('an entry with a quantity above 1000 is refused', () => setDoc(doc(staff, 'stockMoves/x5'), move('staff1', { quantity: 1001 })));
await no('an entry with a product id of 65 characters is refused', () => setDoc(doc(staff, 'stockMoves/x6'), move('staff1', { itemId: 'a'.repeat(65) })));
await no('an entry with a product id that is not text is refused', () => setDoc(doc(staff, 'stockMoves/x7'), move('staff1', { itemId: 5 })));
await no('an entry claiming another creator is refused', () => setDoc(doc(staff, 'stockMoves/x8'), move('someone-else')));
await no('an entry id with a dot is refused', () => setDoc(doc(staff, 'stockMoves/bad.id'), move('staff1')));
await no('non-staff cannot create an entry', () => setDoc(doc(outsider, 'stockMoves/x9'), move('outsider')));
await ok('staff can change what an entry holds', () => updateDoc(doc(staff, 'stockMoves/m1'), { itemId: 's1', quantity: 2, updatedAt: later, updatedBy: 'staff1' }));
await no('the creation time of an entry cannot change', () => updateDoc(doc(staff, 'stockMoves/m1'), { createdAt: later, updatedAt: later, updatedBy: 'staff1' }));
await no('the creator of an entry cannot change', () => updateDoc(doc(staff, 'stockMoves/m1'), { createdBy: 'staff2', updatedAt: later, updatedBy: 'staff1' }));
await no('an entry update cannot claim another editor', () => updateDoc(doc(staff, 'stockMoves/m1'), { updatedAt: later, updatedBy: 'staff2' }));
await no('writing an entry that already exists as if it were new is refused', () => setDoc(doc(staff, 'stockMoves/m1'), move('staff1', { createdAt: later })));
await no('non-staff cannot delete an entry', () => deleteDoc(doc(outsider, 'stockMoves/m1')));
await ok('staff can delete an entry', () => deleteDoc(doc(staff, 'stockMoves/rec2')));

// The same writes the app makes: a record's change as one transaction that reads the entry and the product, then writes both.
const peek = async (path) => {
  let data = null;
  await env.withSecurityRulesDisabled(async (ctx) => {
    const snap = await getDoc(doc(ctx.firestore(), path));
    data = snap.exists() ? snap.data() : null;
  });
  return data;
};
const sync = (db, uid, recordId, itemId, change) =>
  runTransaction(db, async (tx) => {
    const moveRef = doc(db, 'stockMoves', recordId);
    const itemRef = doc(db, 'stock', itemId);
    const moveSnap = await tx.get(moveRef);
    const itemSnap = await tx.get(itemRef);
    const quantity = itemSnap.data().quantity + change;
    tx.update(itemRef, { quantity, updatedAt: serverTimestamp(), updatedBy: uid });
    if (change === 0) return;
    if (change > 0) {
      // Put back and drop the entry (a record deleted).
      tx.delete(moveRef);
    } else if (moveSnap.exists()) {
      tx.update(moveRef, { itemId, quantity: -change, updatedAt: serverTimestamp(), updatedBy: uid });
    } else {
      tx.set(moveRef, { itemId, quantity: -change, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), createdBy: uid, updatedBy: uid });
    }
  });
await ok('a new record takes a sheet: the product and the entry change together', () => sync(staff, 'staff1', 'tx1', 't1', -1));
await check('... the product lost one sheet and the entry says which', async () => {
  assert.strictEqual((await peek('stock/t1')).quantity, 9);
  const entry = await peek('stockMoves/tx1');
  assert.deepStrictEqual([entry.itemId, entry.quantity, entry.createdBy], ['t1', 1, 'staff1']);
});
await ok('the same record changed again updates its entry', () => sync(staff, 'staff1', 'tx1', 't1', -1));
await ok('a record deleted puts its sheet back and drops its entry', () => sync(staff, 'staff1', 'tx1', 't1', 1));
await check('... the sheet is back and the entry is gone', async () => {
  assert.strictEqual((await peek('stock/t1')).quantity, 9);
  assert.strictEqual(await peek('stockMoves/tx1'), null);
});
await no('non-staff cannot run the same transaction', () => sync(outsider, 'outsider', 'tx2', 't1', -1));
await no('a transaction that would take the stock below 0 is refused as a whole', () =>
  runTransaction(staff, async (tx) => {
    tx.update(doc(staff, 'stock/t2'), { quantity: -1, updatedAt: serverTimestamp(), updatedBy: 'staff1' });
    tx.set(doc(staff, 'stockMoves/tx3'), { itemId: 't2', quantity: 4, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), createdBy: 'staff1', updatedBy: 'staff1' });
  }),
);
await check('... and nothing of it was written', async () => {
  assert.strictEqual((await peek('stock/t2')).quantity, 3);
  assert.strictEqual(await peek('stockMoves/tx3'), null);
});

// The old-record catch-up: one product and many entries in a single transaction, and a decline as a batch of entries.
const chunk = (db, uid, itemId, ids) =>
  runTransaction(db, async (tx) => {
    const itemRef = doc(db, 'stock', itemId);
    const snap = await tx.get(itemRef);
    tx.update(itemRef, { quantity: snap.data().quantity - ids.length, updatedAt: serverTimestamp(), updatedBy: uid });
    for (const id of ids) {
      tx.set(doc(db, 'stockMoves', id), { itemId, quantity: 1, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), createdBy: uid, updatedBy: uid });
    }
  });
const decline = (db, uid, ids) => {
  const batch = writeBatch(db);
  for (const id of ids) {
    batch.set(doc(db, 'stockMoves', id), { itemId: '', quantity: 0, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), createdBy: uid, updatedBy: uid });
  }
  return batch.commit();
};
await ok('old records are taken out of a product in one transaction', () => chunk(staff, 'staff1', 't1', ['c1', 'c2', 'c3']));
await check('... three sheets gone, three entries written', async () => {
  assert.strictEqual((await peek('stock/t1')).quantity, 9 - 3);
  for (const id of ['c1', 'c2', 'c3']) assert.strictEqual((await peek(`stockMoves/${id}`)).itemId, 't1');
});
await no('doing the same again (another phone, at the same time) is refused: nothing is taken twice', () => chunk(staff, 'staff1', 't1', ['c1', 'c2', 'c3']));
await no('a chunk that includes one entry that exists is refused as a whole', () => chunk(staff, 'staff1', 't1', ['c3', 'c4', 'c5']));
await check('... the stock is unchanged and the new entries were not written', async () => {
  assert.strictEqual((await peek('stock/t1')).quantity, 6);
  assert.strictEqual(await peek('stockMoves/c4'), null);
  assert.strictEqual(await peek('stockMoves/c5'), null);
});
await ok('old records can be left as they are: entries with no product, in one batch', () => decline(staff, 'staff1', ['d1', 'd2']));
await no('a batch that includes one entry that exists is refused as a whole', () => decline(staff, 'staff1', ['d2', 'd3']));
await check('... the other entry of that batch was not written', async () => {
  assert.strictEqual(await peek('stockMoves/d3'), null);
});
await no('non-staff cannot decline old records', () => decline(outsider, 'outsider', ['d4']));

// --- buy list
await ok('staff can add a buy line', () => setDoc(doc(staff, 'shopping/m1'), buy('staff1')));
await no('buy line with quantity 0 is refused', () => setDoc(doc(staff, 'shopping/m2'), buy('staff1', { quantity: 0 })));
await no('buy line with a non-boolean done is refused', () => setDoc(doc(staff, 'shopping/m3'), buy('staff1', { done: 'yes' })));
await no('buy line with an empty name is refused', () => setDoc(doc(staff, 'shopping/m4'), buy('staff1', { name: '' })));
await ok('an old buy line without an amount can be ticked', () => updateDoc(doc(staff, 'shopping/b1'), { done: true, updatedAt: later, updatedBy: 'staff1' }));
await ok('staff can delete a buy line', () => deleteDoc(doc(staff, 'shopping/m1')));

// --- saved lists
await ok('staff can save the lists', () => setDoc(doc(staff, 'settings/options'), { examTypes: ['A'], filmTypes: ['B'], doctors: ['C'] }));
await no('lists with an unknown key are refused', () => setDoc(doc(staff, 'settings/options'), { examTypes: [], filmTypes: [], doctors: [], extra: 1 }));
await no('a list of 201 exam types is refused', () => setDoc(doc(staff, 'settings/options'), { examTypes: Array(201).fill('x'), filmTypes: [], doctors: [] }));
await no('another settings document is refused', () => setDoc(doc(staff, 'settings/other'), { a: 1 }));

// --- anything else
await no('an unknown collection is closed even for staff (read)', () => getDoc(doc(staff, 'secrets/one')));
await no('an unknown collection is closed even for staff (write)', () => setDoc(doc(staff, 'secrets/one'), { a: 1 }));

console.log(`\n${pass} passed, ${fail} failed`);
await env.cleanup();
process.exit(fail ? 1 : 0);
