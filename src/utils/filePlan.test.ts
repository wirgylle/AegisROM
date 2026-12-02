import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  moveKind,
  planHasWork,
  resolveKeptPath,
  sortPlanItems,
  summarizeFilePlan,
  type FilePlanItem,
} from './filePlan.ts';

test('вид переноса / move kind', () => {
  assert.equal(moveKind(true, true), null);
  assert.equal(moveKind(true, false), 'rename');
  assert.equal(moveKind(false, true), 'move');
  assert.equal(moveKind(false, false), 'moveRename');
});

test('сводка считает переносы, дубли и объём / summary counts moves, duplicates and size', () => {
  const items: FilePlanItem[] = [
    { kind: 'move', from: 'a.nes', bytes: 10 },
    { kind: 'moveRename', from: 'b.nes', bytes: 10 },
    { kind: 'rename', from: 'c.nes', bytes: 10 },
    { kind: 'multiDisc', from: 'd.cue', bytes: 10 },
    { kind: 'dup', from: 'e.nes', bytes: 100 },
    { kind: 'junk', from: 'f [b].nes', bytes: 50 },
  ];
  assert.deepEqual(summarizeFilePlan({ items }), {
    moves: 2,
    renames: 2,
    multiDisc: 1,
    dups: 1,
    junk: 1,
    removeBytes: 150,
  });
});

test('пустой план без шагов не требует подтверждения / empty plan without steps needs no confirm', () => {
  assert.equal(planHasWork({ items: [], followUps: [] }), false);
  assert.equal(planHasWork({ items: [], followUps: ['scrape'] }), true);
});

test('оставленный файл по цепочке keptId / kept file through the keptId chain', () => {
  const byId = new Map([
    ['a', { status: 'duplicate_clone', keptId: 'b', relativePath: 'nes/a.nes' }],
    ['b', { status: 'duplicate_clone', keptId: 'c', relativePath: 'nes/b.nes' }],
    ['c', { status: 'verified', relativePath: 'nes/c.nes' }],
    ['x', { status: 'duplicate_clone', keptId: 'y', relativePath: 'x' }],
    ['y', { status: 'duplicate_clone', keptId: 'x', relativePath: 'y' }],
  ]);
  assert.equal(resolveKeptPath({ keptId: 'a' }, byId), 'nes/c.nes');
  assert.equal(resolveKeptPath({ keptId: 'x' }, byId), undefined);
  assert.equal(resolveKeptPath({}, byId), undefined);
});

test('удаление в начале списка / removals go first', () => {
  const out = sortPlanItems([
    { kind: 'move', from: 'b', bytes: 0 },
    { kind: 'dup', from: 'z', bytes: 0 },
    { kind: 'move', from: 'a', bytes: 0 },
  ]);
  assert.deepEqual(out.map((i) => i.from), ['z', 'a', 'b']);
});
