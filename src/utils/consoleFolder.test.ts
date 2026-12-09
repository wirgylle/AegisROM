import { test } from 'node:test';
import assert from 'node:assert/strict';
import { consoleFromRomPath, consoleOfFolderName } from './consoleFolder.ts';

test('PS2 folder in a generation folder is PS2, not PS1', () => {
  assert.equal(consoleFromRomPath('128bit/ps2/God of War (USA).iso', '.iso'), 'ps2');
  assert.equal(consoleFromRomPath('5_128bit_6thGen (PS2, Dreamcast, GameCube, Xbox)/ps2/Game.iso', '.iso'), 'ps2');
  assert.equal(consoleFromRomPath('PS2/Game.iso', '.iso'), 'ps2');
  assert.equal(consoleFromRomPath('Sony - PlayStation 2/Game.chd', '.chd'), 'ps2');
  assert.equal(consoleFromRomPath('PlayStation 2/Game.iso', '.iso'), 'ps2');
});

test('other 6th/7th gen folders', () => {
  assert.equal(consoleOfFolderName('gc'), 'gc');
  assert.equal(consoleOfFolderName('GameCube'), 'gc');
  assert.equal(consoleOfFolderName('dc'), 'dreamcast');
  assert.equal(consoleOfFolderName('wii'), 'wii');
  assert.equal(consoleOfFolderName('xbox'), 'xbox');
  assert.equal(consoleOfFolderName('ps3'), 'ps3');
  assert.equal(consoleOfFolderName('switch'), 'switch');
});

test('old aliases still work', () => {
  assert.equal(consoleFromRomPath('psx/Crash.cue', '.cue'), 'psx');
  assert.equal(consoleFromRomPath('PlayStation/Crash.cue', '.cue'), 'psx');
  assert.equal(consoleFromRomPath('megadrive/Sonic.md', '.md'), 'genesis');
  assert.equal(consoleFromRomPath('famicom/Mario.nes', '.nes'), 'famicom');
  assert.equal(consoleFromRomPath('nes/x.iso', '.iso'), null);
  assert.equal(consoleFromRomPath('ports/game.sh', '.sh'), 'ports');
});

test('nearest folder wins; unknown folders give null', () => {
  assert.equal(consoleFromRomPath('psx/ps2/Game.iso', '.iso'), 'ps2');
  assert.equal(consoleFromRomPath('128bit/Game.iso', '.iso'), null);
  assert.equal(consoleFromRomPath('Game.iso', '.iso'), null);
  assert.equal(consoleFromRomPath('4_32_64bit_3D (PlayStation 1, Nintendo 64)/Game.iso', '.iso'), null);
});
