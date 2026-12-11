import { registerHooks } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function resolveTsFile(candidatePath) {
  if (fs.existsSync(candidatePath) && fs.statSync(candidatePath).isFile()) {
    return pathToFileURL(candidatePath).href;
  }
  for (const ext of ['.ts', '.tsx', '.mts', '.mjs', '.js']) {
    const withExt = candidatePath + ext;
    if (fs.existsSync(withExt) && fs.statSync(withExt).isFile()) {
      return pathToFileURL(withExt).href;
    }
  }
  const indexTs = path.join(candidatePath, 'index.ts');
  if (fs.existsSync(indexTs)) return pathToFileURL(indexTs).href;
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const target = path.join(projectRoot, 'src', specifier.slice(2));
      const resolved = resolveTsFile(target);
      if (resolved) return { url: resolved, shortCircuit: true };
    }
    if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const target = path.resolve(parentDir, specifier);
      const resolved = resolveTsFile(target);
      if (resolved) return { url: resolved, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith('.json')) {
      const filePath = fileURLToPath(url);
      return {
        format: 'json',
        source: fs.readFileSync(filePath, 'utf8'),
        shortCircuit: true,
      };
    }
    return nextLoad(url, context);
  },
});
