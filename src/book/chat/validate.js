// Airport and date validation for the chat (issue #2, plan step: validate.*).
// Every check returns { ok: true, value } or { ok: false, prompt }, where prompt
// is the clarifying question to show the passenger. Bad input never throws.
// "today" is passed in as YYYY-MM-DD so results do not depend on the clock.

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const valid = (value) => ({ ok: true, value });
const invalid = (prompt) => ({ ok: false, prompt });
const clean = (input) => (typeof input === 'string' ? input.trim() : '');

function validateAirport(input, airports) {
  const code = clean(input).toUpperCase();
  if (airports.includes(code)) return valid(code);
  return invalid(`I don't recognize that airport. Please use one of these codes: ${airports.join(', ')}.`);
}

function validateDestination(input, origin, airports) {
  const result = validateAirport(input, airports);
  if (result.ok && result.value === origin) {
    return invalid(`Your destination must be different from your origin (${origin}). Where are you flying to?`);
  }
  return result;
}

// Rejects dates that match the pattern but do not exist, such as 2027-02-30,
// which Date would otherwise roll over to March.
function isCalendarDate(text) {
  const match = DATE_PATTERN.exec(text);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

// YYYY-MM-DD strings sort chronologically, so plain comparison is enough below.
function validateDeparture(input, today) {
  const date = clean(input);
  if (!isCalendarDate(date)) {
    return invalid('Please enter your departure as a real date in YYYY-MM-DD format.');
  }
  if (date <= today) {
    return invalid(`Your departure date must be after today (${today}). When would you like to leave?`);
  }
  return valid(date);
}

function validateReturn(input, departure) {
  const date = clean(input);
  if (!isCalendarDate(date)) {
    return invalid('Please enter your return as a real date in YYYY-MM-DD format.');
  }
  if (date < departure) {
    return invalid(`Your return must be on or after your departure (${departure}). When would you like to come back?`);
  }
  return valid(date);
}

const CABINS = ['economy', 'premium economy', 'business', 'first'];
const BUDGET_PATTERN = /^\$?(\d{1,3}(,\d{3})+|\d+)(\.\d{1,2})?$/;

function validatePassengers(input) {
  const text = clean(input);
  if (/^[1-9]$/.test(text)) return valid(Number(text));
  return invalid('Please enter the number of passengers as a whole number from 1 to 9.');
}

function validateCabin(input) {
  const cabin = clean(input).toLowerCase();
  if (CABINS.includes(cabin)) return valid(cabin);
  return invalid(`Please choose a cabin: ${CABINS.join(', ')}.`);
}

// Budget is one total for the whole trip, in a single currency.
function validateBudget(input) {
  const text = clean(input);
  const amount = BUDGET_PATTERN.test(text) ? Number(text.replace(/[$,]/g, '')) : 0;
  if (amount > 0) return valid(amount);
  return invalid('Please enter your total budget as an amount above zero, such as 900 or $1,200.');
}

module.exports = {
  validateAirport,
  validateDestination,
  validateDeparture,
  validateReturn,
  validatePassengers,
  validateCabin,
  validateBudget,
};
