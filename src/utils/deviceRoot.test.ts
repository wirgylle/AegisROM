import test from 'node:test';
import assert from 'node:assert/strict';
import { aliasDeviceRoot, devicePartitionDir, deviceRootSegment, openBuildRoot, probeDeviceRoot } from './deviceRoot.ts';

// Папка в памяти с интерфейсом FileSystemDirectoryHandle. / In-memory folder with the FileSystemDirectoryHandle interface.
class MemDir {
  kind = 'directory' as const;
  dirs = new Map<string, MemDir>();
  name: string;
  constructor(name: string) {
    this.name = name;
  }
  async getDirectoryHandle(name: string, opts?: { create?: boolean }) {
    let d = this.dirs.get(name);
    if (!d) {
      if (!opts?.create) throw Object.assign(new Error(name), { name: 'NotFoundError' });
      d = new MemDir(name);
      this.dirs.set(name, d);
    }
    return d;
  }
  async *values() {
    for (const d of this.dirs.values()) yield d;
  }
}

const dirWith = (name: string, ...children: string[]) => {
  const d = new MemDir(name);
  for (const c of children) d.dirs.set(c, new MemDir(c));
  return d;
};

test('only R36S has a partition segment', () => {
  assert.equal(deviceRootSegment('r36s_arkos'), 'EASYROMS');
  assert.equal(deviceRootSegment('miyoo_anbernic'), '');
  assert.equal(deviceRootSegment('steamdeck_emudeck'), '');
});

test('card root with psx and bios is the partition: EASYROMS/psx leads to root/psx', async () => {
  const card = dirWith('\\', 'psx', 'bios', 'tools');
  const br = await openBuildRoot(card, 'r36s_arkos');
  assert.equal(br.isPartition, true);
  const psx = await (await br.root.getDirectoryHandle('EASYROMS', { create: true })).getDirectoryHandle('psx', { create: true });
  assert.equal(psx, card.dirs.get('psx'));
  assert.equal(card.dirs.has('EASYROMS'), false);
  assert.equal(await devicePartitionDir(br), br.root);
});

test('a folder named EASYROMS is the partition even when empty', async () => {
  const card = dirWith('EASYROMS');
  const br = await openBuildRoot(card, 'r36s_arkos');
  assert.equal(br.isPartition, true);
  await (await br.root.getDirectoryHandle('easyroms', { create: true })).getDirectoryHandle('gba', { create: true });
  assert.deepEqual([...card.dirs.keys()], ['gba']);
});

test('an empty PC folder keeps EASYROMS inside, BIOS and ports go there too', async () => {
  const pc = dirWith('MyBuild');
  const br = await openBuildRoot(pc, 'r36s_arkos');
  assert.equal(br.isPartition, false);
  const part = await devicePartitionDir(br);
  assert.equal(part, pc.dirs.get('EASYROMS'));
});

test('a nested EASYROMS from earlier exports: new export writes to the root, update keeps the nested one', async () => {
  const card = dirWith('\\', 'psx', 'bios', 'EASYROMS');
  const fresh = await openBuildRoot(card, 'r36s_arkos');
  assert.equal(fresh.isPartition, true);
  assert.equal(fresh.strayNested, 'EASYROMS');
  const upd = await openBuildRoot(card, 'r36s_arkos', { keepNested: true });
  assert.equal(upd.isPartition, false);
  assert.equal(await upd.root.getDirectoryHandle('EASYROMS'), card.dirs.get('EASYROMS'));
});

test('other profiles are untouched', async () => {
  const card = dirWith('\\', 'psx', 'bios');
  const br = await openBuildRoot(card, 'miyoo_anbernic');
  assert.equal(br.root, card);
  assert.equal(br.isPartition, false);
});

test('probe counts known partition folders, the wrapper is applied once', async () => {
  const card = dirWith('\\', 'psx', 'gba', 'Photos');
  const pr = await probeDeviceRoot(card, 'EASYROMS');
  assert.equal(pr.knownCount, 2);
  const a = aliasDeviceRoot(card, 'EASYROMS');
  const again = await openBuildRoot(a, 'r36s_arkos');
  assert.equal(again.root, a);
  assert.equal(again.isPartition, true);
});
