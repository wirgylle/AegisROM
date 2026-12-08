import test from 'node:test';
import assert from 'node:assert/strict';
import { effectiveSide, summarizeChoices, type SaveSyncItem } from './saveSync.ts';

const base = { rom: 'snes/A.sfc', suffix: '.srm', libPath: '', devPath: '', libSize: 1, devSize: 1 };
const items: SaveSyncItem[] = [
  { ...base, id: '1', action: 'conflict', newer: 'device' },
  { ...base, id: '2', action: 'conflict', newer: 'library' },
  { ...base, id: '3', action: 'toDevice' },
  { ...base, id: '4', action: 'fromDevice' },
];

test('по умолчанию побеждает более новое / newer wins by default', () => {
  assert.equal(effectiveSide(items[0], undefined), 'device');
  assert.equal(effectiveSide(items[1], 'newer'), 'library');
  assert.equal(effectiveSide(items[2], undefined), 'library');
  assert.equal(effectiveSide(items[3], undefined), 'device');
});

test('выбор пользователя и пропуск / user choice and skip', () => {
  assert.equal(effectiveSide(items[0], 'library'), 'library');
  assert.equal(effectiveSide(items[2], 'skip'), null);
  assert.equal(effectiveSide(items[3], 'library'), null);
  assert.deepEqual(summarizeChoices(items, { '1': 'library', '4': 'skip' }), { toDevice: 3, fromDevice: 0, skipped: 1 });
});
