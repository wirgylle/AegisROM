import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bufferActionKind,
  indexLibraryMatches,
  resolveExistingPolicy,
  summarizeBufferActions,
  uniqueSiblingName,
} from './bufferConflicts.ts';

test('индекс библиотеки: только проверенные, первый выигрывает / library index: verified only, first wins', () => {
  const idx = indexLibraryMatches([
    { id: 'a', consoleCode: 'psx', comparisonKey: 'tekken 3', status: 'duplicate_clone' },
    { id: 'b', consoleCode: 'psx', comparisonKey: 'tekken 3', status: 'verified' },
    { id: 'c', consoleCode: 'psx', comparisonKey: 'tekken 3', status: 'verified' },
  ]);
  assert.equal(idx.get('psx::tekken 3')?.id, 'b');
  assert.equal(idx.size, 1);
});

test('решение строки важнее общего / row choice beats the global one', () => {
  assert.equal(resolveExistingPolicy('x', {}, 'keep_old'), 'keep_old');
  assert.equal(resolveExistingPolicy('x', { x: 'replace' }, 'keep_old'), 'replace');
  assert.equal(resolveExistingPolicy('x', { x: 'bogus' as any }, 'keep_both'), 'keep_both');
});

test('вид действия / action kind', () => {
  const base = { dedup1G1R: true, deleteJunkPermanently: false, matchesLibrary: false, policy: 'keep_old' as const };
  assert.equal(bufferActionKind({ ...base, status: 'verified' }), 'sort');
  assert.equal(bufferActionKind({ ...base, status: 'junk_bad_dump' }), 'junk_move');
  assert.equal(bufferActionKind({ ...base, status: 'duplicate_clone' }), 'quarantine');
  assert.equal(bufferActionKind({ ...base, status: 'duplicate_clone', deleteJunkPermanently: true }), 'junk_delete');
  assert.equal(bufferActionKind({ ...base, status: 'duplicate_clone', dedup1G1R: false }), 'copy_rename');
  assert.equal(bufferActionKind({ ...base, status: 'verified', matchesLibrary: true }), 'keep_old');
  assert.equal(bufferActionKind({ ...base, status: 'verified', matchesLibrary: true, policy: 'replace' }), 'replace');
  // Клон 1G1R уходит в карантин, даже если есть в библиотеке. / A 1G1R clone goes to quarantine anyway.
  assert.equal(bufferActionKind({ ...base, status: 'duplicate_clone', matchesLibrary: true, policy: 'replace' }), 'quarantine');
});

test('итоги / totals', () => {
  const s = summarizeBufferActions([{ actionKind: 'sort' }, { actionKind: 'sort' }, { actionKind: 'replace' }]);
  assert.deepEqual(s, { sort: 2, replace: 1 });
});

test('свободное имя рядом / free sibling name', () => {
  const names = new Set(['tekken 3 (usa).chd', 'tekken 3 (usa) (2).chd']);
  assert.equal(uniqueSiblingName('Tekken 3 (USA).chd', (n) => names.has(n)), 'Tekken 3 (USA) (3).chd');
  assert.equal(uniqueSiblingName('Other.chd', (n) => names.has(n)), 'Other.chd');
  assert.equal(uniqueSiblingName('noext', (n) => n === 'noext'), 'noext (2)');
});
