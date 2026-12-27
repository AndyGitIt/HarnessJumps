// Itinerary and fares APIs (issue #2, plan step: api/client.*).
// The real APIs do not exist yet. This mock defines the interface they must meet:
//
//   searchItineraries({ origin, destination, departure, return })
//     -> Promise<Array<{ id, stops, durationMinutes }>>   round-trip totals
//   getFares({ itineraryIds, cabin, passengers })
//     -> Promise<Array<{ itineraryId, currency, priceTotal }>>   all passengers
const fixture = require('./fixtures/flights.json');

/** Offers the same made-up flights on every route and date. */
function createMockClient({ currency, cabinMultipliers, flights } = fixture) {
  const idFor = (origin, destination, suffix) => `${origin}-${destination}-${suffix}`;

  return {
    async searchItineraries({ origin, destination }) {
      return flights.map(({ suffix, stops, durationMinutes }) => ({
        id: idFor(origin, destination, suffix),
        stops,
        durationMinutes,
      }));
    },

    async getFares({ itineraryIds, cabin, passengers }) {
      return itineraryIds.flatMap((itineraryId) => {
        const flight = flights.find(({ suffix }) => itineraryId.endsWith(`-${suffix}`));
        if (!flight) return [];
        const priceTotal = flight.economyFare * cabinMultipliers[cabin] * passengers;
        return [{ itineraryId, currency, priceTotal }];
      });
    },
  };
}

module.exports = { createMockClient };
