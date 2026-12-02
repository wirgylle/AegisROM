import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RUNNING_TASKS, canRunTogether, findBlockingTask } from './taskConflicts.ts';

test('та же задача дважды не идёт / the same task never runs twice', () => {
  for (const t of RUNNING_TASKS) assert.equal(canRunTogether(t, t), false);
});

test('совместимость симметрична / compatibility is symmetric', () => {
  const all = [...RUNNING_TASKS, 'libraryPick', 'bufferPick'] as const;
  for (const a of all) for (const b of all) assert.equal(canRunTogether(a, b), canRunTogether(b, a), `${a}/${b}`);
});

test('скан ромов блокирует скраппер и проверку / a ROM scan blocks the scraper and the check', () => {
  assert.equal(findBlockingTask('scrape', { scan: true }), 'scan');
  assert.equal(findBlockingTask('checkRoms', { scan: true }), 'scan');
  assert.equal(findBlockingTask('libraryPick', { scan: true }), 'scan');
});

test('совместимые идут вместе / compatible tasks run together', () => {
  assert.equal(findBlockingTask('checkRoms', { scrape: true }), null);
  assert.equal(findBlockingTask('scrape', { checkRoms: true, sdRepair: true }), null);
  assert.equal(findBlockingTask('bufferPick', { scan: true, scrape: true }), null);
  assert.equal(findBlockingTask('sdRepair', { scrape: true, checkRoms: true }), null);
});

test('файлы ромов и флешка конфликтуют / ROM file operations and SD repair conflict', () => {
  assert.equal(findBlockingTask('sdRepair', { organize: true }), 'organize');
  assert.equal(findBlockingTask('sdRepair', { scan: true }), 'scan');
  assert.equal(findBlockingTask('bufferPick', { buffer: true }), 'buffer');
  assert.equal(findBlockingTask('scrape', { cleanMedia: true }), 'cleanMedia');
});

test('ничего не идёт — ничего не блокирует / nothing running blocks nothing', () => {
  assert.equal(findBlockingTask('scan', {}), null);
});
