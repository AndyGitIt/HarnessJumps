// Supports acceptance criterion 2: invalid dates and airports get a clarifying
// prompt, not an error. The full chat recovery test comes with the state slice.
const test = require('node:test');
const assert = require('node:assert/strict');
const airports = require('../../src/book/api/fixtures/airports.json');
const {
  validateAirport,
  validateDestination,
  validateDeparture,
  validateReturn,
} = require('../../src/book/chat/validate.js');

const TODAY = '2026-12-27';

function assertPrompt(result, pattern) {
  assert.equal(result.ok, false);
  assert.match(result.prompt, pattern);
}

test('known airports are accepted and normalized', () => {
  assert.deepStrictEqual(validateAirport(' sfo ', airports), { ok: true, value: 'SFO' });
});

test('unknown or missing airports prompt with the valid codes', () => {
  for (const input of ['ZZZ', 'San Francisco', '', undefined, null, 42]) {
    assertPrompt(validateAirport(input, airports), /ATL, BOS/);
  }
});

test('destination must be a known airport other than the origin', () => {
  assert.deepStrictEqual(validateDestination('JFK', 'SFO', airports), { ok: true, value: 'JFK' });
  assertPrompt(validateDestination('sfo', 'SFO', airports), /different from your origin/);
  assertPrompt(validateDestination('ZZZ', 'SFO', airports), /don't recognize/);
});

test('malformed or impossible dates prompt for the format', () => {
  for (const input of ['01/02/2027', '2027-1-2', '2027-02-30', '2027-13-01', '2027-02-29', 'soon', '', undefined, null]) {
    assertPrompt(validateDeparture(input, TODAY), /YYYY-MM-DD/);
    assertPrompt(validateReturn(input, '2027-01-10'), /YYYY-MM-DD/);
  }
});

test('departure must be after today', () => {
  assertPrompt(validateDeparture('2026-12-26', TODAY), /after today/);
  assertPrompt(validateDeparture(TODAY, TODAY), /after today/);
  assert.deepStrictEqual(validateDeparture('2026-12-28', TODAY), { ok: true, value: '2026-12-28' });
});

test('leap days are accepted in leap years', () => {
  assert.deepStrictEqual(validateDeparture('2028-02-29', TODAY), { ok: true, value: '2028-02-29' });
});

test('return must be on or after departure', () => {
  assertPrompt(validateReturn('2027-01-09', '2027-01-10'), /on or after/);
  assert.deepStrictEqual(validateReturn('2027-01-10', '2027-01-10'), { ok: true, value: '2027-01-10' });
});
