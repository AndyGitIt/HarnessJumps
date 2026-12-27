// Serves the /book page and its chat endpoint (issue #2, plan step: page.*).
//
//   GET    /book        the page
//   GET    /book/chat   where the conversation stands, so a reload can resume it
//   POST   /book/chat   { message } -> the next question or the ranked options
//   DELETE /book/chat   start over
const http = require('node:http');
const { randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const defaultAirports = require('./api/fixtures/airports.json');
const { createMockClient } = require('./api/client.js');
const { findOptions } = require('./chat/options.js');
const { answer, createConversationStore, nextQuestion } = require('./chat/state.js');
const { tripSummary } = require('./chat/summary.js');

const MAX_BODY_BYTES = 4096;
const SESSION_COOKIE = /(?:^|;\s*)book_session=([0-9a-f-]{36})(?:;|$)/;

const SECURITY_HEADERS = {
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; " +
    "base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
};

const asset = (name, type) => ({
  type: `${type}; charset=utf-8`,
  body: readFileSync(path.join(__dirname, 'public', name)),
});
const ASSETS = {
  '/book': asset('index.html', 'text/html'),
  '/book/app.js': asset('app.js', 'text/javascript'),
  '/book/style.css': asset('style.css', 'text/css'),
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// The server's local date as YYYY-MM-DD.
function localToday() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

async function readMessage(request) {
  if (!/^application\/json\b/i.test(request.headers['content-type'] ?? '')) {
    throw new HttpError(415, 'Expected application/json.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, 'That message is too long.');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))?.message;
  } catch {
    throw new HttpError(400, 'Expected a JSON body.');
  }
}

function createApp({
  client = createMockClient(),
  store = createConversationStore(),
  airports = defaultAirports,
  today = localToday,
} = {}) {
  function send(response, status, type, body, headers = {}) {
    response.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': type, ...headers });
    response.end(body);
  }

  function sendJson(response, status, body, headers) {
    send(response, status, 'application/json; charset=utf-8', JSON.stringify(body), {
      'Cache-Control': 'no-store',
      ...headers,
    });
  }

  async function describe(slots, reply) {
    if (reply !== null) return { status: 200, body: { reply, slots, options: [], summary: null } };
    try {
      const options = await findOptions(slots, client);
      const found = options.length > 0;
      return {
        status: 200,
        body: {
          reply: found
            ? 'Here are your best options.'
            : 'I found no flights for this trip. Choose "Start over" to try another.',
          slots,
          options,
          // Shown only above ranked options; null when a detail is missing.
          summary: found ? tripSummary(slots) : null,
        },
      };
    } catch (error) {
      console.error('Flight search failed:', error);
      return {
        status: 502,
        body: {
          reply: 'Flight search is unavailable right now. Your answers are saved; send any message to try again.',
          slots,
          options: [],
          summary: null,
        },
      };
    }
  }

  async function handleChat(request, response) {
    const existing = SESSION_COOKIE.exec(request.headers.cookie ?? '')?.[1];
    const sessionId = existing ?? randomUUID();
    const headers = existing
      ? {}
      : { 'Set-Cookie': `book_session=${sessionId}; Path=/book; HttpOnly; SameSite=Strict` };

    let slots;
    let reply;
    if (request.method === 'GET') {
      slots = store.load(sessionId);
      reply = nextQuestion(slots);
    } else if (request.method === 'POST') {
      const message = await readMessage(request);
      // No await between load and save, so concurrent messages cannot overwrite each other.
      ({ slots, reply } = answer(store.load(sessionId), message, { airports, today: today() }));
      store.save(sessionId, slots);
    } else if (request.method === 'DELETE') {
      slots = {};
      reply = nextQuestion(slots);
      store.save(sessionId, slots);
    } else {
      throw new HttpError(405, 'Method not allowed.');
    }

    const { status, body } = await describe(slots, reply);
    sendJson(response, status, body, headers);
  }

  return http.createServer(async (request, response) => {
    try {
      const pathname = request.url.split('?')[0];
      if (pathname === '/book/chat') return await handleChat(request, response);
      const file = Object.hasOwn(ASSETS, pathname) ? ASSETS[pathname] : null;
      if (!file) throw new HttpError(404, 'Not found.');
      if (request.method !== 'GET') throw new HttpError(405, 'Method not allowed.');
      return send(response, 200, file.type, file.body);
    } catch (error) {
      const known = error instanceof HttpError;
      if (!known) console.error('Request failed:', error);
      return sendJson(
        response,
        known ? error.status : 500,
        { error: known ? error.message : 'Something went wrong.' },
        { Connection: 'close' },
      );
    }
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT ?? 3000);
  createApp().listen(port, '127.0.0.1', () => {
    console.log(`Listening on http://127.0.0.1:${port}/book`);
  });
}

module.exports = { createApp };
