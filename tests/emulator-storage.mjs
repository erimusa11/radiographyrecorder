// Stands in for src/lib/storage.ts when the app's database code runs in Node against the Firestore emulator
// (see stock-moves.emulator.test.mjs). Signs in as a test user by handing the emulator a mock token.
import { initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, getFirestore, setLogLevel, Timestamp } from 'firebase/firestore';

export const READ_TIMEOUT_MS = 12_000;
export const WRITE_TIMEOUT_MS = 15_000;
export const isLocal = () => false;

setLogLevel('error');

const connections = new Map();
let db = null;
/** Connects to the emulator as the user with this uid; from then on the app's database code works as that user. */
export function connect(uid, projectId, host, port) {
  if (!connections.has(uid)) {
    const instance = getFirestore(initializeApp({ projectId }, `emulator-${uid}`));
    connectFirestoreEmulator(instance, host, port, { mockUserToken: { sub: uid, user_id: uid } });
    connections.set(uid, instance);
  }
  db = connections.get(uid);
}
export function firestore() {
  if (!db) throw new Error('not-connected');
  return db;
}

// The phone's own storage is not used here.
export const readLocal = async (_key, fallback) => fallback;
export const writeLocal = async () => {};
export const updateLocal = async () => {};
export const exclusiveLocal = (job) => job();
export const millis = (value) => (value instanceof Timestamp ? value.toMillis() : typeof value === 'number' ? value : Date.now());
