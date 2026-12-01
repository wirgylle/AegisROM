import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isBiosDirName, isBiosRow, isInBiosDir, isKnownBiosFile } from './biosFilter.ts';

test('BIOS folder names', () => {
  for (const n of ['bios', 'BIOS', '_bios', 'bioses', 'PSX BIOS', 'bios (ps1)', 'bios-psx']) assert.ok(isBiosDirName(n), n);
  for (const n of ['Biosphere', 'Symbiosis', 'psx', 'roms', 'biosx', '']) assert.ok(!isBiosDirName(n), n);
});

test('BIOS folder anywhere in the path, not the file name', () => {
  assert.ok(isInBiosDir('psx/bios/scph1001.bin'));
  assert.ok(isInBiosDir('BIOS/dc/dc_boot.bin'));
  assert.ok(!isInBiosDir('psx/Crash Bandicoot (USA).bin'));
  assert.ok(!isInBiosDir('bios.bin'));
});

test('Known BIOS by CRC + size or by name + size', () => {
  // scph5501.bin, Sony - PlayStation (libretro System.dat)
  assert.ok(isKnownBiosFile('anything.bin', 524288, '8D8CB7E4'));
  assert.ok(isKnownBiosFile('scph5501.bin', 524288));
  assert.ok(!isKnownBiosFile('scph5501.bin', 1234));
  assert.ok(!isKnownBiosFile('Some Game (USA).bin', 524288, 'DEADBEEF'));
});

test('Database rows that are BIOS', () => {
  assert.ok(isBiosRow({ relativePath: 'roms/bios/whatever.bin', totalBytes: 10 }));
  assert.ok(isBiosRow({ oldFile: 'x.bin', relativePath: 'psx/x.bin', totalBytes: 524288, serial: '8d8cb7e4', crc32: '8d8cb7e4' }));
  assert.ok(!isBiosRow({ relativePath: 'psx/Game.bin', totalBytes: 524288, serial: 'DEADBEEF' }));
  assert.ok(!isBiosRow({ relativePath: 'ports/bios/x.sh', portMasterSlug: 'x' }));
});
