// gamelist.xml пишет только выгрузка сборки (решения Valentin №4, №6): ни раскладка, ни 1G1R, ни буфер,
// ни Редактор, ни «Экспорт» не создают его в папках библиотеки.
// gamelist.xml is written only by the build export; no library tool creates it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ALLOWED = new Set(['SmartBuildsAndConverterTab.tsx']);

test('gamelist.xml создаётся только в выгрузке сборки', () => {
  const hits: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) {
        walk(p);
        continue;
      }
      if (!/\.(ts|tsx)$/.test(name) || name.endsWith('.test.ts') || ALLOWED.has(name)) continue;
      const text = readFileSync(p, 'utf8');
      if (/getFileHandle\(\s*['"]gamelist\.xml['"]\s*,\s*\{\s*create:\s*true/.test(text)) hits.push(p);
      if (/writeGamelistXmlToHandle/.test(text)) hits.push(`${p} (writeGamelistXmlToHandle)`);
    }
  };
  walk(join(import.meta.dirname, '..'));
  assert.deepEqual(hits, []);
});
