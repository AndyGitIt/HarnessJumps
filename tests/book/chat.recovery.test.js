// Acceptance criterion 2 at the conversation level: invalid input gets a
// clarifying prompt, keeps earlier answers, and the passenger can carry on.
const test = require('node:test');
const assert = require('node:assert/strict');
const airports = require('../../src/book/api/fixtures/airports.json');
const { answer, nextQuestion } = require('../../src/book/chat/state.js');

const context = { airports, today: '2026-12-27' };

test('a conversation recovers from an invalid answer at every step', () => {
  const script = [
    ['ZZZ', /don't recognize/, 'SFO'],
    ['SFO', /different from your origin/, 'JFK'],
    ['2026-02-30', /YYYY-MM-DD/, '2027-01-10'],
    ['2027-01-09', /on or after/, '2027-01-17'],
    ['0', /1 to 9/, '2'],
    ['sofa', /choose a cabin/, 'Economy'],
    ['cheap', /total budget/, '$1,200'],
  ];

  let slots = {};
  for (const [bad, prompt, good] of script) {
    const rejected = answer(slots, bad, context);
    assert.match(rejected.reply, prompt);
    assert.equal(rejected.complete, false);
    assert.deepStrictEqual(rejected.slots, slots);

    const accepted = answer(slots, good, context);
    assert.equal(accepted.reply, nextQuestion(accepted.slots));
    slots = accepted.slots;
  }

  assert.deepStrictEqual(slots, {
    origin: 'SFO',
    destination: 'JFK',
    departure: '2027-01-10',
    return: '2027-01-17',
    passengers: 2,
    cabin: 'economy',
    budget: 1200,
  });
  assert.deepStrictEqual(answer(slots, 'hello', context), { slots, reply: null, complete: true });
});

test('missing or non-text input prompts at every step', () => {
  let slots = {};
  for (const good of ['SFO', 'JFK', '2027-01-10', '2027-01-17', '2', 'economy', '900']) {
    for (const input of ['', undefined, null, {}]) {
      const result = answer(slots, input, context);
      assert.equal(result.complete, false);
      assert.ok(result.reply);
      assert.deepStrictEqual(result.slots, slots);
    }
    slots = answer(slots, good, context).slots;
  }
  assert.equal(nextQuestion(slots), null);
});

test('out-of-range passengers and malformed budgets are rejected', () => {
  const beforePassengers = { origin: 'SFO', destination: 'JFK', departure: '2027-01-10', return: '2027-01-17' };
  for (const input of ['10', '-1', '1.5', 'two']) {
    assert.match(answer(beforePassengers, input, context).reply, /1 to 9/);
  }
  const beforeBudget = { ...beforePassengers, passengers: 1, cabin: 'first' };
  for (const input of ['0', '-5', '1,2', '9.999', '1e3']) {
    assert.match(answer(beforeBudget, input, context).reply, /total budget/);
  }
});
