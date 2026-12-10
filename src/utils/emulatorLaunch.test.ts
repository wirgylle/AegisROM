import { test } from 'node:test';
import assert from 'node:assert/strict';
import { biosNeedForLaunch } from './emulatorLaunch.ts';

test('PS2 в PCSX2 и LRPS2 без BIOS не идёт / PS2 needs a BIOS in PCSX2 and LRPS2', () => {
  assert.equal(biosNeedForLaunch('PS2', 'PCSX2 Qt (Sony PlayStation 2 — Vulkan/DX12)'), 'required');
  assert.equal(biosNeedForLaunch('ps2', 'RetroArch (LRPS2)'), 'required');
});

test('PS1: DuckStation требует, ядро RetroArch — нет / PS1: DuckStation requires, RetroArch core does not', () => {
  assert.equal(biosNeedForLaunch('PSX', 'DuckStation (Sony PlayStation 1 — 4K PGXP)'), 'required');
  assert.equal(biosNeedForLaunch('PSX', 'RetroArch (Ядро SwanStation / PCSX-ReARMed — PS1)'), 'recommended');
});

test('NES без BIOS / NES needs none', () => {
  assert.equal(biosNeedForLaunch('NES', 'RetroArch (Mesen)'), 'none');
});
