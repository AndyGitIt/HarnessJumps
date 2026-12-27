// Requirement: in-progress conversation state persists for 30 minutes.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createConversationStore } = require('../../src/book/chat/state.js');

const MINUTE = 60 * 1000;

function storeWithClock() {
  const clock = { time: 0 };
  return { clock, store: createConversationStore({ now: () => clock.time }) };
}

test('state survives until just before 30 minutes, then expires', () => {
  const { clock, store } = storeWithClock();
  store.save('a', { origin: 'SFO' });
  clock.time = 30 * MINUTE - 1;
  assert.deepStrictEqual(store.load('a'), { origin: 'SFO' });
  clock.time = 30 * MINUTE;
  assert.deepStrictEqual(store.load('a'), {});
});

test('saving restarts the 30 minutes, reading does not', () => {
  const { clock, store } = storeWithClock();
  store.save('a', { origin: 'SFO' });
  clock.time = 20 * MINUTE;
  store.save('a', { origin: 'SFO', destination: 'JFK' });
  clock.time = 45 * MINUTE;
  assert.deepStrictEqual(store.load('a'), { origin: 'SFO', destination: 'JFK' });
  clock.time = 50 * MINUTE;
  assert.deepStrictEqual(store.load('a'), {});
});

test('sessions are separate and callers cannot change stored state', () => {
  const { store } = storeWithClock();
  const slots = { origin: 'SFO' };
  store.save('a', slots);
  slots.origin = 'LAX';
  store.load('a').origin = 'BOS';
  assert.deepStrictEqual(store.load('a'), { origin: 'SFO' });
  assert.deepStrictEqual(store.load('b'), {});
});
