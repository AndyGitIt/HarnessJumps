// Conversation state for the chat (issue #2, plan step: state.*).
// A fixed sequence of slots, so there is always a defined next question.
const {
  validateAirport,
  validateDestination,
  validateDeparture,
  validateReturn,
  validatePassengers,
  validateCabin,
  validateBudget,
} = require('./validate.js');

const TTL_MS = 30 * 60 * 1000;

// context is { airports, today }; see validate.js.
const STEPS = [
  {
    slot: 'origin',
    question: 'Where are you flying from? Please use an airport code, such as SFO.',
    validate: (input, slots, context) => validateAirport(input, context.airports),
  },
  {
    slot: 'destination',
    question: 'Where are you flying to?',
    validate: (input, slots, context) => validateDestination(input, slots.origin, context.airports),
  },
  {
    slot: 'departure',
    question: 'What date do you leave? (YYYY-MM-DD)',
    validate: (input, slots, context) => validateDeparture(input, context.today),
  },
  {
    slot: 'return',
    question: 'What date do you come back? (YYYY-MM-DD)',
    validate: (input, slots) => validateReturn(input, slots.departure),
  },
  {
    slot: 'passengers',
    question: 'How many passengers are traveling?',
    validate: (input) => validatePassengers(input),
  },
  {
    slot: 'cabin',
    question: 'Which cabin would you like: economy, premium economy, business, or first?',
    validate: (input) => validateCabin(input),
  },
  {
    slot: 'budget',
    question: 'What is your total budget in USD for the whole trip?',
    validate: (input) => validateBudget(input),
  },
];

const nextStep = (slots) => STEPS.find(({ slot }) => !(slot in slots));

/** The question to ask next, or null once every slot is filled. */
function nextQuestion(slots) {
  return nextStep(slots)?.question ?? null;
}

/**
 * Applies one passenger message. Invalid input leaves the slots unchanged and
 * returns the clarifying prompt as the reply. reply is null when complete.
 */
function answer(slots, input, context) {
  const step = nextStep(slots);
  if (!step) return { slots, reply: null, complete: true };

  const result = step.validate(input, slots, context);
  if (!result.ok) return { slots, reply: result.prompt, complete: false };

  const updated = { ...slots, [step.slot]: result.value };
  const reply = nextQuestion(updated);
  return { slots: updated, reply, complete: reply === null };
}

/**
 * In-memory conversations keyed by session id. Each save restarts the 30-minute
 * expiry; reading does not. State is lost if the server process restarts.
 */
function createConversationStore({ now = Date.now, ttlMs = TTL_MS } = {}) {
  const conversations = new Map();

  function removeExpired() {
    for (const [id, { expiresAt }] of conversations) {
      if (now() >= expiresAt) conversations.delete(id);
    }
  }

  return {
    /** Returns the saved slots, or empty slots for a new or expired session. */
    load(sessionId) {
      removeExpired();
      return { ...conversations.get(sessionId)?.slots };
    },
    save(sessionId, slots) {
      removeExpired();
      conversations.set(sessionId, { slots: { ...slots }, expiresAt: now() + ttlMs });
    },
  };
}

module.exports = { nextQuestion, answer, createConversationStore, TTL_MS };
