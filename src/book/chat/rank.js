// Pure ranking for itinerary options (issue #2, plan step: rank.*).
// Same input always yields the same output: no clock, no randomness, no I/O.
// Options are ordered by: within budget first, then fewest stops, then lowest
// total price, then shortest duration, then id (the final tie-break keeps the
// order total, so the fixture test can pin it byte-for-byte).

const TOP_N = 3;

function compareOptions(a, b) {
  if (a.overBudget !== b.overBudget) return a.overBudget ? 1 : -1;
  if (a.stops !== b.stops) return a.stops - b.stops;
  if (a.priceTotal !== b.priceTotal) return a.priceTotal - b.priceTotal;
  if (a.durationMinutes !== b.durationMinutes) return a.durationMinutes - b.durationMinutes;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

// Templated rationale: built only from the option's own fields, so the same
// fields always produce the same text.
function rationale(option, overBudget) {
  const stops = option.stops === 0 ? 'Nonstop' : `${option.stops} stop${option.stops === 1 ? '' : 's'}`;
  const hours = Math.floor(option.durationMinutes / 60);
  const minutes = option.durationMinutes % 60;
  const duration = `${hours}h ${String(minutes).padStart(2, '0')}m`;
  const budget = overBudget ? 'over budget' : 'within budget';
  return `${stops}, ${duration}, ${option.priceTotal} ${option.currency}, ${budget}`;
}

/**
 * @param {{budget: number}} slots  budget is a single total in the options' currency
 * @param {Array<{id: string, currency: string, priceTotal: number, durationMinutes: number, stops: number}>} options
 * @returns {Array<{rank: number, id: string, priceTotal: number, currency: string, rationale: string}>}
 */
function rankOptions(slots, options) {
  const scored = options.map((o) => ({
    id: o.id,
    currency: o.currency,
    priceTotal: o.priceTotal,
    durationMinutes: o.durationMinutes,
    stops: o.stops,
    overBudget: o.priceTotal > slots.budget,
  }));
  scored.sort(compareOptions);
  return scored.slice(0, TOP_N).map((o, i) => ({
    rank: i + 1,
    id: o.id,
    priceTotal: o.priceTotal,
    currency: o.currency,
    rationale: rationale(o, o.overBudget),
  }));
}

module.exports = { rankOptions, TOP_N };
