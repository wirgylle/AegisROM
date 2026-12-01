// Группы по папке на диске, а не по объекту. / Groups per folder on disk, not per handle object.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupByDirHandle } from './dirGroups.ts';

class H {
  path: string;
  constructor(path: string) {
    this.path = path;
  }
  async isSameEntry(o: H) {
    return o.path === this.path;
  }
}

test('fresh handle objects of one folder land in one group', async () => {
  const items = Array.from({ length: 1000 }, (_, i) => ({ id: i, dir: new H(i % 2 ? 'roms/snes' : 'roms/nes') }));
  const groups = await groupByDirHandle(items, (x) => x.dir);
  assert.equal(groups.length, 2);
  assert.equal(groups[0][1].length + groups[1][1].length, 1000);
});

test('items without a folder are skipped', async () => {
  const groups = await groupByDirHandle([{ dir: null }, { dir: new H('a') }], (x) => x.dir);
  assert.equal(groups.length, 1);
});
