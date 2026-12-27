// Turns completed chat slots into ranked options using the itinerary and fares APIs.
const { rankOptions } = require('./rank.js');

const asArray = (response) => (Array.isArray(response) ? response : []);

/**
 * Returns up to 3 ranked options, or [] when nothing is available. Itineraries
 * without a usable fare are left out. A rejected API call is passed to the caller.
 */
async function findOptions(slots, client) {
  const itineraries = asArray(await client.searchItineraries({
    origin: slots.origin,
    destination: slots.destination,
    departure: slots.departure,
    return: slots.return,
  })).filter((itinerary) => itinerary?.id);
  if (itineraries.length === 0) return [];

  const fares = asArray(await client.getFares({
    itineraryIds: itineraries.map(({ id }) => id),
    cabin: slots.cabin,
    passengers: slots.passengers,
  }));
  const fareById = new Map(
    fares
      .filter((fare) => Number.isFinite(fare?.priceTotal))
      .map((fare) => [fare.itineraryId, fare]),
  );

  const priced = itineraries
    .filter(({ id }) => fareById.has(id))
    .map((itinerary) => {
      const { currency, priceTotal } = fareById.get(itinerary.id);
      return { ...itinerary, currency, priceTotal };
    });
  return rankOptions({ budget: slots.budget }, priced);
}

module.exports = { findOptions };
