// Угадывание жанра: только целые слова (Q3). / Genre guessing: whole words only (Q3).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inferGenreAndYear, titleHasWord } from './consoleSteamCatalog.ts';

test('titleHasWord matches whole words and phrases only', () => {
  assert.equal(titleHasWord('Aerobiz Supersonic', 'sonic'), false);
  assert.equal(titleHasWord('Sonic the Hedgehog 2', 'sonic'), true);
  assert.equal(titleHasWord("Chip 'n Dale: Rescue Rangers", 'chip'), true);
  assert.equal(titleHasWord('Final Fantasy VIII', 'final fantasy vii'), false);
  assert.equal(titleHasWord('Super Mario Bros.', 'Mario'), true);
});

test('inferGenreAndYear: substrings no longer misfire, mixed-case rules work', () => {
  assert.notEqual(inferGenreAndYear('Aerobiz Supersonic', 'snes').genre, 'Platformer / Платформер');
  assert.equal(inferGenreAndYear('Sonic the Hedgehog', 'genesis').genre, 'Platformer / Платформер');
  assert.equal(inferGenreAndYear('OutRun', 'genesis').genre, 'Racing / Гонки');
  assert.equal(inferGenreAndYear('Out Run', 'mastersystem').genre, 'Racing / Гонки');
  assert.equal(inferGenreAndYear('DuckTales', 'nes').genre, 'Platformer / Платформер');
  assert.equal(inferGenreAndYear('Duck Tales 2', 'nes').genre, 'Platformer / Платформер');
});
