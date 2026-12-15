// Lets Node run the app's pure TypeScript files directly: maps "@/..." to src/ and finds ".ts" for extensionless imports.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function find(base) {
  for (const suffix of ['.ts', '.tsx', '/index.ts']) if (existsSync(base + suffix)) return base + suffix;
  return null;
}

export async function resolve(specifier, context, next) {
  if (specifier.startsWith('@/')) {
    const file = find(path.join(root, 'src', specifier.slice(2)));
    if (file) return next(pathToFileURL(file).href, context);
  } else if (specifier.startsWith('.') && !path.extname(specifier) && context.parentURL?.startsWith('file:')) {
    const file = find(path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier));
    if (file) return next(pathToFileURL(file).href, context);
  }
  return next(specifier, context);
}
