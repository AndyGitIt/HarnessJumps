// Contract tests: the shape any itinerary/fares client must return, and how the
// chat copes when a response is empty or incomplete.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockClient } = require('../../src/book/api/client.js');
const { findOptions } = require('../../src/book/chat/options.js');

const slots = {
  origin: 'SFO',
  destination: 'JFK',
  departure: '2027-01-10',
  return: '2027-01-17',
  passengers: 2,
  cabin: 'economy',
  budget: 900,
};

const stubClient = (itineraries, fares) => ({
  searchItineraries: async () => itineraries,
  getFares: async () => fares,
});

test('mock client meets the interface', async () => {
  const client = createMockClient();
  const itineraries = await client.searchItineraries(slots);
  assert.ok(itineraries.length >= 3);
  for (const { id, stops, durationMinutes } of itineraries) {
    assert.equal(typeof id, 'string');
    assert.ok(Number.isInteger(stops) && stops >= 0);
    assert.ok(Number.isInteger(durationMinutes) && durationMinutes > 0);
  }

  const itineraryIds = itineraries.map(({ id }) => id);
  for (const cabin of ['economy', 'premium economy', 'business', 'first']) {
    const fares = await client.getFares({ itineraryIds, cabin, passengers: 2 });
    assert.deepStrictEqual(fares.map(({ itineraryId }) => itineraryId), itineraryIds);
    assert.ok(fares.every(({ currency, priceTotal }) => currency === 'USD' && priceTotal > 0));
  }
});

test('completed slots yield three ranked options with rationale', async () => {
  assert.deepStrictEqual(await findOptions(slots, createMockClient()), [
    { rank: 1, id: 'SFO-JFK-3', priceTotal: 770, currency: 'USD', rationale: 'Nonstop, 11h 15m, 770 USD, within budget' },
    { rank: 2, id: 'SFO-JFK-1', priceTotal: 840, currency: 'USD', rationale: 'Nonstop, 11h 00m, 840 USD, within budget' },
    { rank: 3, id: 'SFO-JFK-2', priceTotal: 620, currency: 'USD', rationale: '1 stop, 14h 05m, 620 USD, within budget' },
  ]);
});

test('null or empty responses yield no options', async () => {
  const itinerary = { id: 'X', stops: 0, durationMinutes: 60 };
  for (const empty of [null, undefined, []]) {
    assert.deepStrictEqual(await findOptions(slots, stubClient(empty, [])), []);
    assert.deepStrictEqual(await findOptions(slots, stubClient([itinerary], empty)), []);
  }
});

test('itineraries without a usable fare are left out', async () => {
  const itineraries = ['A', 'B', 'C'].map((id) => ({ id, stops: 0, durationMinutes: 60 }));
  const fares = [
    null,
    { itineraryId: 'A', currency: 'USD', priceTotal: 100 },
    { itineraryId: 'B', currency: 'USD', priceTotal: null },
  ];
  const options = await findOptions(slots, stubClient([null, ...itineraries], fares));
  assert.deepStrictEqual(options.map(({ id }) => id), ['A']);
});

test('an API failure reaches the caller', async () => {
  const client = { ...stubClient([], []), searchItineraries: async () => { throw new Error('unavailable'); } };
  await assert.rejects(findOptions(slots, client), /unavailable/);
});
