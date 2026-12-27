// One-line trip summary shown above the ranked options on /book (issue #5).
// Pure: the same slots always give the same text. Returns null when a required
// detail is missing, so the caller shows no summary and no error.

const CABIN_LABELS = {
  economy: 'Economy',
  'premium economy': 'Premium economy',
  business: 'Business',
  first: 'First',
};

const money = new Intl.NumberFormat('en-US');

const isPresent = (value) => value !== undefined && value !== null && value !== '';

/**
 * @param {{origin?: string, destination?: string, departure?: string, return?: string,
 *          passengers?: number, cabin?: string, budget?: number}} slots
 * @returns {string | null}
 */
function tripSummary(slots) {
  const required = ['origin', 'destination', 'departure', 'passengers', 'cabin', 'budget'];
  if (!required.every((key) => isPresent(slots[key]))) return null;
  const cabin = CABIN_LABELS[slots.cabin];
  if (!cabin) return null;

  // One-way trips have no return date; the chat currently always asks for one.
  const dates = isPresent(slots.return)
    ? `${slots.departure} to ${slots.return}`
    : slots.departure;
  const passengers = `${slots.passengers} ${slots.passengers === 1 ? 'passenger' : 'passengers'}`;
  return `${slots.origin} → ${slots.destination}, ${dates}, ${passengers}, ${cabin}, budget ${money.format(slots.budget)} USD`;
}

module.exports = { tripSummary };
