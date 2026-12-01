import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { hasAchievementSet, raHashArcade, raHashBytes, raHashKind } from './achievements.ts';

const md5 = (b: Uint8Array | string) => createHash('md5').update(b).digest('hex');
const bytes = (s: string) => new TextEncoder().encode(s);

test('raHashKind maps catalog codes', () => {
  assert.equal(raHashKind('NES'), 'nes');
  assert.equal(raHashKind('fds'), 'nes');
  assert.equal(raHashKind('gba'), 'plain');
  assert.equal(raHashKind('psx'), '');
  assert.equal(raHashKind('nds'), '');
});

test('raHashBytes skips headers like rcheevos', () => {
  const body = bytes('A'.repeat(32));
  const nes = new Uint8Array(16 + body.length);
  nes.set(bytes('NES\x1a'));
  nes.set(body, 16);
  assert.equal(raHashBytes('nes', nes), md5(body));
  assert.equal(raHashBytes('nes', body), md5(body));

  const snes = new Uint8Array(0x2000 + 512).map((_, i) => i & 0xff);
  assert.equal(raHashBytes('snes', snes), md5(snes.subarray(512)));

  const pce = new Uint8Array(0x2000 + 512).map((_, i) => (i * 7) & 0xff);
  assert.equal(raHashBytes('pce', pce), md5(pce.subarray(512)));

  const lynx = new Uint8Array(64 + body.length);
  lynx.set(bytes('LYNX\x00'));
  lynx.set(body, 64);
  assert.equal(raHashBytes('lynx', lynx), md5(body));

  assert.equal(raHashBytes('', body), '');
});

test('raHashBytes normalizes N64 byte order', () => {
  const z64 = new Uint8Array([0x80, 0x37, 0x12, 0x40, 1, 2, 3, 4]);
  const v64 = new Uint8Array([0x37, 0x80, 0x40, 0x12, 2, 1, 4, 3]);
  const n64 = new Uint8Array([0x40, 0x12, 0x37, 0x80, 4, 3, 2, 1]);
  assert.equal(raHashBytes('n64', v64), md5(z64));
  assert.equal(raHashBytes('n64', n64), md5(z64));
  assert.equal(raHashBytes('n64', z64), md5(z64));
  assert.equal(raHashBytes('n64', new Uint8Array([1, 2, 3, 4])), '');
});

test('raHashArcade hashes the set name', () => {
  assert.equal(raHashArcade('C:\\roms\\arcade\\sf2.zip'), md5('sf2'));
  assert.equal(raHashArcade('mslug'), md5('mslug'));
});

test('hasAchievementSet', () => {
  assert.equal(hasAchievementSet({ status: 'supported', gameId: 1 }), true);
  assert.equal(hasAchievementSet({ status: 'other-version', gameId: 1 }), true);
  assert.equal(hasAchievementSet({ status: 'none' }), false);
  assert.equal(hasAchievementSet(null), false);
});
