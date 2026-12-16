// Like ts-alias-hooks.mjs, and also swaps the app's storage module (src/lib/storage.ts, which needs the phone) for
// tests/emulator-storage.mjs, so that the app's own database code can run against the Firestore emulator.
import { resolve as aliasResolve } from './ts-alias-hooks.mjs';

export async function resolve(specifier, context, next) {
  if (specifier === '@/lib/storage') return { url: new URL('./emulator-storage.mjs', import.meta.url).href, shortCircuit: true };
  return aliasResolve(specifier, context, next);
}
