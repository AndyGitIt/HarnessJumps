// Trip summary line (issue #5). Output is pinned by a fixture, so wording changes are deliberate.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { tripSummary } = require('../../src/book/chat/summary.js');

const load = (name) => JSON.parse(readFileSync(path.join(__dirname, 'fixtures', name), 'utf8'));
const FULL = { origin: 'SFO', destination: 'JFK', departure: '2027-01-10', return: '2027-01-17', passengers: 2, cabin: 'economy', budget: 900 };

test('a fixed input gives exactly the expected summary line', () => {
  const { input, expected } = load('summary.input.json');
  assert.equal(tripSummary(input), expected);
});

test('the fixed round-trip input matches the pinned line', () => {
  assert.equal(
    tripSummary(FULL),
    'SFO → JFK, 2027-01-10 to 2027-01-17, 2 passengers, Economy, budget 900 USD',
  );
});

test('a one-way trip omits the return date', () => {
  const { return: _omit, ...oneWay } = FULL;
  assert.equal(tripSummary(oneWay), 'SFO → JFK, 2027-01-10, 2 passengers, Economy, budget 900 USD');
});

test('cabin uses the display label and budget groups thousands', () => {
  assert.equal(
    tripSummary({ ...FULL, passengers: 1, cabin: 'premium economy', budget: 1200 }),
    'SFO → JFK, 2027-01-10 to 2027-01-17, 1 passenger, Premium economy, budget 1,200 USD',
  );
});

for (const field of ['origin', 'destination', 'departure', 'passengers', 'cabin', 'budget']) {
  test(`missing ${field} gives no summary and no error`, () => {
    const { [field]: _omit, ...slots } = FULL;
    assert.equal(tripSummary(slots), null);
  });
}

test('an empty slot counts as missing', () => {
  assert.equal(tripSummary({ ...FULL, origin: '' }), null);
});
