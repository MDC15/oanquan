import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidRpsChoice, randomRpsChoice, resolveRps } from './rps';

test('resolveRps determines every Rock-Paper-Scissors matchup accurately', () => {
  assert.equal(resolveRps('rock', 'rock'), 'draw');
  assert.equal(resolveRps('paper', 'paper'), 'draw');
  assert.equal(resolveRps('scissors', 'scissors'), 'draw');

  assert.equal(resolveRps('rock', 'scissors'), 0);
  assert.equal(resolveRps('scissors', 'paper'), 0);
  assert.equal(resolveRps('paper', 'rock'), 0);

  assert.equal(resolveRps('scissors', 'rock'), 1);
  assert.equal(resolveRps('paper', 'scissors'), 1);
  assert.equal(resolveRps('rock', 'paper'), 1);
});

test('randomRpsChoice returns valid choices across rng boundaries', () => {
  assert.equal(randomRpsChoice(() => 0), 'rock');
  assert.equal(randomRpsChoice(() => 0.4), 'paper');
  assert.equal(randomRpsChoice(() => 0.99), 'scissors');
  assert.equal(isValidRpsChoice('rock'), true);
  assert.equal(isValidRpsChoice('paper'), true);
  assert.equal(isValidRpsChoice('scissors'), true);
  assert.equal(isValidRpsChoice('lizard'), false);
});
